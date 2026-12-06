import type { JetStreamClient } from '@nats-io/jetstream';
import {
  AssessmentCompleted,
  GroupChanged,
  MembershipJoined,
  MembershipLeft,
  newEventId,
  RematchResolved,
  RematchTick,
  SERVICE_POLICY,
  UserDeleted,
  type EventDef,
  type EventEnvelope,
} from '@serenite/contracts';
import { startConsumer } from '@serenite/service-kit';
import type pino from 'pino';
import { projectAssessment } from '../application/project-assessment.js';
import { projectGroup } from '../application/project-group.js';
import { projectJoined, projectLeft } from '../application/project-membership.js';
import { evaluateRematch } from '../application/evaluate-rematch.js';
import type { Evaluate, RecommendationCandidate } from '../application/ports.js';
import type { Trigger } from '../domain/triggers.js';
import { purgeUser } from '../application/purge-user.js';
import { rematchTick } from '../application/rematch-tick.js';
import { resolveProposal } from '../application/resolve-proposal.js';
import type { MatcherConfig } from '../config.js';
import type { Db, Tx } from './prisma.js';
import { createProjections, createRecommendationSource } from './prisma-projections.js';
import { createRematchStore } from './prisma-rematch.js';
import { createUserPurge } from './prisma-user-purge.js';
import { lockUser } from './user-lock.js';

const ALL_TRIGGERS: Trigger[] = ['assessment', 'group_small', 'facilitator_missing'];
const TICK_TIMEOUT_MS = 600_000;

export async function startConsumers(opts: {
  js: JetStreamClient;
  db: Db;
  log: pino.Logger;
  config: MatcherConfig;
  clock?: () => Date;
  durables?: Readonly<Record<string, string>>;
}) {
  const { js, db, log, config, clock = () => new Date(), durables = {} } = opts;
  const floor = config.groupViabilityFloor;
  const rematch = (tx: Tx) => createRematchStore(tx);
  const evaluator =
    (tx: Tx, groups?: RecommendationCandidate[]): Evaluate =>
    (userId, triggers) =>
      evaluateRematch(
        {
          source: {
            ...createRecommendationSource(tx),
            ...(groups && { activeGroups: () => Promise.resolve(groups) }),
          },
          rematch: rematch(tx),
          config,
          newId: newEventId,
        },
        userId,
        clock(),
        triggers,
      );
  const on = <T>(
    def: EventDef<T>,
    handler: (e: EventEnvelope<T>, tx: Tx) => Promise<void>,
    timeoutMs?: number,
  ) => {
    const policy = SERVICE_POLICY.matcher.consume.find((c) => c.filter === def.type);
    if (!policy) throw new Error(`SERVICE_POLICY has no matcher consumer for ${def.type}`);
    return startConsumer<T, Tx>({
      ...(timeoutMs !== undefined && { timeoutMs }),
      js,
      db,
      log,
      def,
      handler,
      stream: policy.stream,
      durable: durables[def.type] ?? policy.durable,
    });
  };
  const running = await Promise.all([
    on(AssessmentCompleted, (e, tx) => projectAssessment(createProjections(tx), e, evaluator(tx))),
    on(GroupChanged, (e, tx) => projectGroup(createProjections(tx), e, floor)),
    on(MembershipJoined, (e, tx) => projectJoined(createProjections(tx), e, floor)),
    on(MembershipLeft, (e, tx) => projectLeft(createProjections(tx), e, evaluator(tx))),
    on(RematchResolved, (e, tx) =>
      resolveProposal({ rematch: rematch(tx), config }, e.data, clock()),
    ),
    // The user's own short transactions do the work; the consumer's only holds the dedup row.
    on(
      RematchTick,
      async () => {
        const groups = await createRecommendationSource(db).activeGroups();
        await rematchTick({
          users: () => createRematchStore(db).usersWithMemberships(),
          evaluateOne: (userId) =>
            db.$transaction(async (tx) => {
              await lockUser(tx, userId);
              await evaluator(tx, groups)(userId, ALL_TRIGGERS);
            }),
        });
      },
      TICK_TIMEOUT_MS,
    ),
    on(UserDeleted, (e, tx) => purgeUser(createUserPurge(tx), e.data.userId)),
  ]);
  return {
    ready: async () => (await Promise.all(running.map((c) => c.ready()))).every(Boolean),
    stop: async () => void (await Promise.all(running.map((c) => c.stop()))),
  };
}

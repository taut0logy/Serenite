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
import type { Evaluate } from '../application/ports.js';
import { purgeUser } from '../application/purge-user.js';
import { rematchTick } from '../application/rematch-tick.js';
import { resolveProposal } from '../application/resolve-proposal.js';
import type { MatcherConfig } from '../config.js';
import type { Db, Tx } from './prisma.js';
import { createProjections, createRecommendationSource } from './prisma-projections.js';
import { createRematchStore } from './prisma-rematch.js';
import { createUserPurge } from './prisma-user-purge.js';
import { lockUser } from './user-lock.js';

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
    (tx: Tx): Evaluate =>
    (userId, triggers) =>
      evaluateRematch(
        { source: createRecommendationSource(tx), rematch: rematch(tx), config, newId: newEventId },
        userId,
        clock(),
        triggers,
      );
  const on = <T>(def: EventDef<T>, handler: (e: EventEnvelope<T>, tx: Tx) => Promise<void>) => {
    const policy = SERVICE_POLICY.matcher.consume.find((c) => c.filter === def.type);
    if (!policy) throw new Error(`SERVICE_POLICY has no matcher consumer for ${def.type}`);
    return startConsumer<T, Tx>({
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
    on(RematchTick, (_e, tx) =>
      rematchTick({
        rematch: rematch(tx),
        lockUser: async (userId) => void (await lockUser(tx, userId)),
        evaluate: evaluator(tx),
      }),
    ),
    on(UserDeleted, (e, tx) => purgeUser(createUserPurge(tx), e.data.userId)),
  ]);
  return {
    ready: async () => (await Promise.all(running.map((c) => c.ready()))).every(Boolean),
    stop: async () => void (await Promise.all(running.map((c) => c.stop()))),
  };
}

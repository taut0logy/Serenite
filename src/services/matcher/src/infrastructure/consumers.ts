import type { JetStreamClient } from '@nats-io/jetstream';
import {
  AssessmentCompleted,
  GroupChanged,
  MembershipJoined,
  MembershipLeft,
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
import { purgeUser } from '../application/purge-user.js';
import type { Db, Tx } from './prisma.js';
import { createProjections } from './prisma-projections.js';
import { createUserPurge } from './prisma-user-purge.js';

export async function startConsumers(opts: {
  js: JetStreamClient;
  db: Db;
  log: pino.Logger;
  groupViabilityFloor: number;
  durables?: Readonly<Record<string, string>>;
}) {
  const { js, db, log, groupViabilityFloor: floor, durables = {} } = opts;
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
    on(AssessmentCompleted, (e, tx) => projectAssessment(createProjections(tx), e)),
    on(GroupChanged, (e, tx) => projectGroup(createProjections(tx), e, floor)),
    on(MembershipJoined, (e, tx) => projectJoined(createProjections(tx), e, floor)),
    on(MembershipLeft, (e, tx) => projectLeft(createProjections(tx), e)),
    on(UserDeleted, (e, tx) => purgeUser(createUserPurge(tx), e.data.userId)),
  ]);
  return {
    ready: async () => (await Promise.all(running.map((c) => c.ready()))).every(Boolean),
    stop: async () => void (await Promise.all(running.map((c) => c.stop()))),
  };
}

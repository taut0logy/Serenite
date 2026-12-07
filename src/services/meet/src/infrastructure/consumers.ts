import type { JetStreamClient } from '@nats-io/jetstream';
import {
  GroupChanged,
  MembershipLeft,
  SERVICE_POLICY,
  SupportOpened,
  UserDeleted,
  type EventDef,
  type EventEnvelope,
} from '@serenite/contracts';
import { startConsumer } from '@serenite/service-kit';
import type pino from 'pino';
import type { MeetDeps } from '../application/deps.js';
import { purgeUser } from '../application/purge-user.js';
import { revokeStaleFacilitators, revokeUser } from '../application/revoke-user.js';
import { createAttendanceStore } from './prisma-attendance-store.js';
import type { Db, Tx } from './prisma.js';

export async function startMeetConsumers(opts: {
  js: JetStreamClient;
  db: Db;
  deps: MeetDeps;
  log: pino.Logger;
  durable?: (policyDurable: string) => string;
}) {
  const { deps } = opts;
  const start = <T>(def: EventDef<T>, handler: (e: EventEnvelope<T>, tx: Tx) => Promise<void>) => {
    const policy = SERVICE_POLICY.meet.consume.find((c) => c.filter === def.type);
    if (!policy) throw new Error(`SERVICE_POLICY has no meet consumer for ${def.type}`);
    return startConsumer<T, Tx>({
      js: opts.js,
      db: opts.db,
      log: opts.log,
      stream: policy.stream,
      durable: opts.durable?.(policy.durable) ?? policy.durable,
      def,
      handler,
      timeoutMs: 30_000,
    });
  };
  const running = await Promise.all([
    start(MembershipLeft, (e) =>
      revokeUser(
        deps,
        e.data.userId,
        { groupId: e.data.groupId },
        'membership_ended',
        deps.clock(),
      ),
    ),
    start(GroupChanged, (e) => revokeStaleFacilitators(deps, e.data, deps.clock())),
    start(SupportOpened, (e) => revokeUser(deps, e.data.memberId, 'all', 'paused', deps.clock())),
    start(UserDeleted, async (e, tx) => {
      await revokeUser(deps, e.data.userId, 'all', 'account_deleted', deps.clock());
      await purgeUser({ attendance: createAttendanceStore(tx) }, e.data.userId);
    }),
  ]);
  return {
    ready: async () => (await Promise.all(running.map((c) => c.ready()))).every(Boolean),
    stop: async () => void (await Promise.all(running.map((c) => c.stop()))),
  };
}

import type { JetStreamClient } from '@nats-io/jetstream';
import {
  AssessmentSummary,
  OccurrenceCancelled,
  OccurrenceRescheduled,
  OccurrenceScheduled,
  SERVICE_POLICY,
  UserDeleted,
  type EventDef,
  type EventEnvelope,
} from '@serenite/contracts';
import { startConsumer } from '@serenite/service-kit';
import type pino from 'pino';
import { cancelOccurrence } from '../application/cancel-occurrence.js';
import type { JobStore } from '../application/ports.js';
import { purgeUser } from '../application/purge-user.js';
import { scheduleOccurrence } from '../application/schedule-occurrence.js';
import { scheduleReassess } from '../application/schedule-reassess.js';
import type { Db, Tx } from './prisma.js';

export async function startConsumers(opts: {
  js: JetStreamClient;
  db: Db;
  store: JobStore;
  log: pino.Logger;
  clock?: () => Date;
  durables?: Readonly<Record<string, string>>;
}) {
  const { js, db, store, log, clock = () => new Date(), durables = {} } = opts;
  const deps = { store };
  const on = <T>(def: EventDef<T>, handler: (e: EventEnvelope<T>) => Promise<void>) => {
    const policy = SERVICE_POLICY.scheduler.consume.find((c) => c.filter === def.type);
    if (!policy) throw new Error(`SERVICE_POLICY has no scheduler consumer for ${def.type}`);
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
  const occurrence = (
    e: EventEnvelope<{ occurrenceId: string; groupId: string; startsAt: string }>,
  ) => scheduleOccurrence(deps, { ...e.data, version: e.aggregateVersion }, clock());
  const running = await Promise.all([
    on(OccurrenceScheduled, occurrence),
    on(OccurrenceRescheduled, occurrence),
    on(OccurrenceCancelled, (e) =>
      cancelOccurrence(deps, { occurrenceId: e.data.occurrenceId, version: e.aggregateVersion }),
    ),
    on(AssessmentSummary, (e) => scheduleReassess(deps, e.data)),
    on(UserDeleted, (e) => purgeUser(deps, e.data.userId)),
  ]);
  return {
    ready: async () => (await Promise.all(running.map((c) => c.ready()))).every(Boolean),
    stop: async () => void (await Promise.all(running.map((c) => c.stop()))),
  };
}

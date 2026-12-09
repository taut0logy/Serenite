import type { JetStreamClient } from '@nats-io/jetstream';
import {
  AnalyticsAdminAction,
  AssistantAdminAction,
  GroupsAdminAction,
  NotifyAdminAction,
  ProfileAdminAction,
  SERVICE_POLICY,
} from '@serenite/contracts';
import { startConsumer } from '@serenite/service-kit';
import type pino from 'pino';
import { entryFromEvent } from '../application/record-audit.js';
import type { Db, Tx } from './prisma.js';
import { recordAudit } from './prisma-audit-store.js';

const defs = [
  ProfileAdminAction,
  GroupsAdminAction,
  NotifyAdminAction,
  AnalyticsAdminAction,
  AssistantAdminAction,
];

export async function startAuditConsumers(opts: {
  js: JetStreamClient;
  db: Db;
  log: pino.Logger;
  durable?: (policy: string) => string;
}): Promise<{ stop(): Promise<void>; ready(): Promise<boolean> }> {
  const running = await Promise.all(
    defs.map((def) => {
      const policy = SERVICE_POLICY.auth.consume.find((c) => c.filter === def.type);
      if (!policy) throw new Error(`SERVICE_POLICY has no auth consumer for ${def.type}`);
      return startConsumer<(typeof def)['data']['_output'], Tx>({
        js: opts.js,
        db: opts.db,
        log: opts.log,
        stream: policy.stream,
        durable: opts.durable?.(policy.durable) ?? policy.durable,
        def,
        handler: (event, tx) => recordAudit(tx, entryFromEvent(event)),
      });
    }),
  );
  return {
    ready: async () => (await Promise.all(running.map((c) => c.ready()))).every(Boolean),
    stop: async () => void (await Promise.all(running.map((c) => c.stop()))),
  };
}

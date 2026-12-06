import type { JetStreamClient } from '@nats-io/jetstream';
import { RiskEscalated, SERVICE_POLICY } from '@serenite/contracts';
import { startConsumer } from '@serenite/service-kit';
import type pino from 'pino';
import { openThread } from '../application/open-thread.js';
import type { SupportDeps } from '../application/ports.js';
import type { Db, Tx } from './prisma.js';

export function startRiskConsumer(opts: {
  js: JetStreamClient;
  db: Db;
  log: pino.Logger;
  deps: (tx: Tx) => SupportDeps;
  durable?: (policyDurable: string) => string;
}) {
  const policy = SERVICE_POLICY.groups.consume.find((c) => c.filter === RiskEscalated.type);
  if (!policy) throw new Error('SERVICE_POLICY has no groups consumer for risk escalations');
  return startConsumer({
    js: opts.js,
    db: opts.db,
    log: opts.log,
    stream: policy.stream,
    durable: opts.durable?.(policy.durable) ?? policy.durable,
    def: RiskEscalated,
    handler: (event, tx) => openThread(opts.deps(tx), event.data),
  });
}

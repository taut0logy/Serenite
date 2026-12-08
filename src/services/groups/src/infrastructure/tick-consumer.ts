import type { JetStreamClient } from '@nats-io/jetstream';
import { OccurrencesTick, SERVICE_POLICY } from '@serenite/contracts';
import { startConsumer } from '@serenite/service-kit';
import type pino from 'pino';
import { materializeOccurrences } from '../application/materialize-occurrences.js';
import { pruneJoinTokens } from '../application/prune-join-tokens.js';
import type { GroupDeps } from '../application/ports.js';
import type { Db, Tx } from './prisma.js';
import { createTokenLog } from './token-log.js';

export function startTickConsumer(opts: {
  js: JetStreamClient;
  db: Db;
  log: pino.Logger;
  deps: (tx: Tx) => GroupDeps;
  durable?: (policyDurable: string) => string;
}) {
  const policy = SERVICE_POLICY.groups.consume.find((c) => c.filter === OccurrencesTick.type);
  if (!policy) throw new Error('SERVICE_POLICY has no groups consumer for the occurrences tick');
  return startConsumer<{ at: string }, Tx>({
    js: opts.js,
    db: opts.db,
    log: opts.log,
    stream: policy.stream,
    durable: opts.durable?.(policy.durable) ?? policy.durable,
    def: OccurrencesTick,
    handler: async (_event, tx) => {
      const deps = opts.deps(tx);
      await materializeOccurrences(deps, deps.clock());
      await pruneJoinTokens(createTokenLog(tx), deps.clock());
    },
  });
}

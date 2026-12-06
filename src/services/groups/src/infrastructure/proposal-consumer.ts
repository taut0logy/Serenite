import type { JetStreamClient } from '@nats-io/jetstream';
import { RematchProposed, SERVICE_POLICY } from '@serenite/contracts';
import { startConsumer } from '@serenite/service-kit';
import type pino from 'pino';
import type { z } from 'zod';
import { storeSuggestion } from '../application/store-suggestion.js';
import type { Db, Tx } from './prisma.js';
import { createSuggestionStore } from './prisma-suggestion-store.js';

export function startProposalConsumer(opts: {
  js: JetStreamClient;
  db: Db;
  log: pino.Logger;
  durable?: (policyDurable: string) => string;
}) {
  const policy = SERVICE_POLICY.groups.consume.find((c) => c.filter === RematchProposed.type);
  if (!policy) throw new Error(`SERVICE_POLICY has no groups consumer for ${RematchProposed.type}`);
  return startConsumer<z.infer<typeof RematchProposed.data>, Tx>({
    js: opts.js,
    db: opts.db,
    log: opts.log,
    stream: policy.stream,
    durable: opts.durable?.(policy.durable) ?? policy.durable,
    def: RematchProposed,
    handler: (e, tx) =>
      storeSuggestion({ suggestions: createSuggestionStore(tx), clock: () => new Date() }, e.data),
  });
}

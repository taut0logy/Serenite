import { jetstream } from '@nats-io/jetstream';
import {
  connectNats,
  createLogger,
  createService,
  dbReady,
  ensureKitSchema,
  natsReady,
  startOutboxRelay,
} from '@serenite/service-kit';
import { parseConfig } from './config.js';
import { startConsumers } from './infrastructure/consumers.js';
import { createHmacPseudonymizer } from './infrastructure/hmac-pseudonymizer.js';
import { createPrisma } from './infrastructure/prisma.js';
import { createRollupStore } from './infrastructure/prisma-rollup-store.js';
import { ensureReaderGrants } from './infrastructure/reader-grants.js';
import { observeRollupAge } from './infrastructure/metrics.js';
import { startRollupLoop } from './infrastructure/rollup-loop.js';

const log = createLogger({ service: 'analytics', level: process.env['LOG_LEVEL'] ?? 'info' });
const config = parseConfig(process.env);
const db = createPrisma(config.databaseUrl);
const nats = connectNats({
  servers: config.natsUrl,
  user: 'analytics',
  pass: config.natsPassword,
  service: 'analytics',
});
let consumerReady = (): Promise<boolean> => Promise.resolve(false);

const app = await createService({
  name: 'analytics',
  publicPort: 4090,
  internalPort: 4091,
  logger: log,
  readiness: [dbReady(db), natsReady(nats), () => consumerReady()],
});
await app.start();
await ensureKitSchema(db);
await ensureReaderGrants(db, log);

const nc = await nats;
const relay = startOutboxRelay({ db, js: jetstream(nc), log, pollMs: 200 });
const pseudo = createHmacPseudonymizer(config.pseudonymKey);
const consumers = await startConsumers({ js: jetstream(nc), db, pseudo, log });
consumerReady = consumers.ready;
let lastRollup: Date | null = null;
observeRollupAge(
  () => lastRollup,
  () => new Date(),
);
const rollup = startRollupLoop(
  {
    store: createRollupStore(db),
    lookbackDays: config.lookbackDays,
    onFamilyFailed: (family, err) => log.error({ err, family }, 'rollup family failed'),
    onSuccess: (at) => {
      lastRollup = at;
      log.debug({ at }, 'rollup done');
    },
  },
  config.rollupMs,
);

const shutdown = async (): Promise<void> => {
  await rollup.stop();
  await consumers.stop();
  await relay.stop();
  await app.stop();
  await nc.drain();
  await db.$disconnect();
};
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void shutdown().then(() => process.exit(0)));
}

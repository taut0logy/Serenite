import { jetstream } from '@nats-io/jetstream';
import { createRemoteJWKSet } from 'jose';
import {
  connectNats,
  createLogger,
  createService,
  createUserTokenVerifier,
  dbReady,
  ensureKitSchema,
  natsReady,
  SessionDenylist,
  startOutboxRelay,
  subscribeRevocations,
  userAuth,
} from '@serenite/service-kit';
import { parseConfig } from './config.js';
import { registerHttp } from './http/app.js';
import { startConsumers } from './infrastructure/consumers.js';
import { createDlqReader } from './infrastructure/dlq-reader.js';
import { createHmacPseudonymizer } from './infrastructure/hmac-pseudonymizer.js';
import { createAuditor } from './infrastructure/prisma-auditor.js';
import { createOverviewReader } from './infrastructure/prisma-overview-reader.js';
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
const denylist = new SessionDenylist();
let consumerReady = (): Promise<boolean> => Promise.resolve(false);

await ensureKitSchema(db);
const app = await createService({
  name: 'analytics',
  publicPort: 4090,
  internalPort: 4091,
  logger: log,
  readiness: [dbReady(db), natsReady(nats), () => consumerReady()],
});
userAuth(
  app.public,
  createUserTokenVerifier({ keys: createRemoteJWKSet(new URL(config.jwksUrl)), denylist }),
);
const nc = await nats;
registerHttp(app.public, {
  sql: db,
  dlq: await createDlqReader(nc),
  audit: createAuditor(db),
  overview: createOverviewReader(db),
});
await app.start();
await ensureReaderGrants(db, log);

const relay = startOutboxRelay({ db, js: jetstream(nc), log, pollMs: 200 });
const pseudo = createHmacPseudonymizer(config.pseudonymKey);
const consumers = await startConsumers({ js: jetstream(nc), db, pseudo, log });
consumerReady = consumers.ready;
let lastRollup = new Date();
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

const revocations = subscribeRevocations(nc, denylist, log);

const shutdown = async (): Promise<void> => {
  revocations.unsubscribe();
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

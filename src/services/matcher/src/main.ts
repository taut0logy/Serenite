import { jetstream } from '@nats-io/jetstream';
import {
  connectNats,
  createLogger,
  createService,
  createUserTokenVerifier,
  dbReady,
  ensureKitSchema,
  natsReady,
  type ReadinessCheck,
  SessionDenylist,
  startOutboxRelay,
  subscribeRevocations,
  userAuth,
} from '@serenite/service-kit';
import { createRemoteJWKSet } from 'jose';
import { parseConfig } from './config.js';
import { registerHttp } from './http/app.js';
import { startConsumers } from './infrastructure/consumers.js';
import { createPrisma } from './infrastructure/prisma.js';
import { createRecommendationSource } from './infrastructure/prisma-projections.js';
import { requiredEnv } from './infrastructure/required-env.js';

const log = createLogger({ service: 'matcher', level: process.env['LOG_LEVEL'] ?? 'info' });
const config = parseConfig(process.env);
const db = createPrisma(requiredEnv(process.env, 'DATABASE_URL'));
const nats = connectNats({
  servers: requiredEnv(process.env, 'NATS_URL'),
  user: 'matcher',
  pass: requiredEnv(process.env, 'NATS_PASSWORD'),
  service: 'matcher',
});
const denylist = new SessionDenylist();

let consumerReady: ReadinessCheck = () => Promise.resolve(false);

const app = await createService({
  name: 'matcher',
  publicPort: 4050,
  internalPort: 4051,
  logger: log,
  readiness: [dbReady(db), natsReady(nats), () => consumerReady()],
  sensitiveRoutes: ['/v1/recommendations'],
});
userAuth(
  app.public,
  createUserTokenVerifier({
    keys: createRemoteJWKSet(new URL(requiredEnv(process.env, 'AUTH_JWKS_URL'))),
    denylist,
  }),
);
registerHttp(app.public, {
  source: createRecommendationSource(db),
  clock: () => new Date(),
  riskHoldDays: config.riskHoldDays,
});
await app.start();
await ensureKitSchema(db);

const nc = await nats;
const relay = startOutboxRelay({ db, js: jetstream(nc), log, pollMs: 200 });
const consumers = await startConsumers({
  js: jetstream(nc),
  db,
  log,
  groupViabilityFloor: config.groupViabilityFloor,
});
consumerReady = consumers.ready;
const revocations = subscribeRevocations(nc, denylist, log);

const shutdown = async (): Promise<void> => {
  await consumers.stop();
  await relay.stop();
  revocations.unsubscribe();
  await app.stop();
  await nc.drain();
  await db.$disconnect();
};
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void shutdown().then(() => process.exit(0)));
}

import { jetstream } from '@nats-io/jetstream';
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
import { createRemoteJWKSet } from 'jose';
import { registerAuthRoutes } from './http/auth-routes.js';
import { createAuth } from './infrastructure/better-auth.js';
import { joinable, outboxPublisher } from './infrastructure/outbox-publisher.js';
import { createPrisma } from './infrastructure/prisma.js';

const env = (key: string): string => {
  const value = process.env[key];
  if (!value) throw new Error(`${key} is not set`);
  return value;
};

const PUBLIC_PORT = 4010;
const log = createLogger({ service: 'auth', level: process.env['LOG_LEVEL'] ?? 'info' });
const db = createPrisma(env('DATABASE_URL'));
const nats = connectNats({
  servers: env('NATS_URL'),
  user: 'auth',
  pass: env('NATS_PASSWORD'),
  service: 'auth',
});
const denylist = new SessionDenylist();
const auth = createAuth({
  db: joinable(db),
  events: outboxPublisher(db),
  clock: () => new Date(),
  config: {
    baseURL: env('WEB_ORIGIN'),
    secret: env('BETTER_AUTH_SECRET'),
    webOrigin: env('WEB_ORIGIN'),
  },
});

const app = await createService({
  name: 'auth',
  publicPort: PUBLIC_PORT,
  internalPort: 4011,
  logger: log,
  readiness: [dbReady(db), natsReady(nats)],
  sensitiveRoutes: ['/v1/auth'],
});
userAuth(
  app.public,
  createUserTokenVerifier({
    keys: createRemoteJWKSet(new URL(`http://127.0.0.1:${PUBLIC_PORT}/v1/auth/jwks`)),
    denylist,
  }),
);
registerAuthRoutes(app.public, auth);
await app.start();
await ensureKitSchema(db);

const nc = await nats;
const relay = startOutboxRelay({ db, js: jetstream(nc), log, pollMs: 200 });
const revocations = subscribeRevocations(nc, denylist, log);

const shutdown = async (): Promise<void> => {
  await relay.stop();
  revocations.unsubscribe();
  await app.stop();
  await nc.drain();
  await db.$disconnect();
};
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void shutdown().then(() => process.exit(0)));
}

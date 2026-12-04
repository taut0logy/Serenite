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
import { purgeUnverified } from './application/purge-unverified.js';
import { registerAltchaRoutes } from './http/altcha-routes.js';
import { registerDeleteAccount } from './http/account-routes.js';
import { forwardTo, registerAuthRoutes } from './http/auth-routes.js';
import { registerKeyVaultRoutes } from './http/key-vault-routes.js';
import { registerSignUp } from './http/sign-up-guard.js';
import { createAltcha } from './infrastructure/altcha.js';
import { createAuth, socialProviders } from './infrastructure/better-auth.js';
import { createAesKeySealer } from './infrastructure/aes-key-sealer.js';
import { createKeyVault, createSessionStart } from './infrastructure/key-vault.js';
import { transactionalOutbox } from './infrastructure/outbox-publisher.js';
import { createPrisma } from './infrastructure/prisma.js';
import { createReauthState } from './infrastructure/reauth-state.js';
import { createUserPurge } from './infrastructure/user-purge.js';

const env = (key: string): string => {
  const value = process.env[key];
  if (!value) throw new Error(`${key} is not set`);
  return value;
};

const PUBLIC_PORT = 4010;
const HOUR_MS = 60 * 60 * 1000;
const log = createLogger({ service: 'auth', level: process.env['LOG_LEVEL'] ?? 'info' });
const db = createPrisma(env('DATABASE_URL'));
const nats = connectNats({
  servers: env('NATS_URL'),
  user: 'auth',
  pass: env('NATS_PASSWORD'),
  service: 'auth',
});
const denylist = new SessionDenylist();
const clock = () => new Date();
const altcha = createAltcha(db, env('ALTCHA_HMAC_KEY'));
const sealer = createAesKeySealer(env('KEY_ENCRYPTION_KEY_ID'), env('KEY_ENCRYPTION_KEY'));
const auth = createAuth({
  db,
  clock,
  config: {
    baseURL: env('WEB_ORIGIN'),
    secret: env('BETTER_AUTH_SECRET'),
    webOrigin: env('WEB_ORIGIN'),
    socialProviders: socialProviders(process.env),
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
const forward = forwardTo(auth);
registerAltchaRoutes(app.public, altcha);
registerSignUp(app.public, forward, altcha, async (p) => (await auth.$context).password.hash(p));
registerDeleteAccount(app.public, forward, createReauthState(auth, db), clock);
registerKeyVaultRoutes(app.public, {
  vault: createKeyVault(db),
  sealer,
  sessionStart: createSessionStart(db),
  clock,
});
registerAuthRoutes(app.public, forward);
await app.start();
await ensureKitSchema(db);

const nc = await nats;
const relay = startOutboxRelay({ db, js: jetstream(nc), log, pollMs: 200 });
const revocations = subscribeRevocations(nc, denylist, log);
const outbox = transactionalOutbox(db);
const users = createUserPurge(outbox.db);
const cleanup = (): void => {
  Promise.all([
    purgeUnverified({ users, events: outbox.events, clock }, { olderThanHours: 48 }),
    altcha.prune(),
  ]).catch((err: unknown) => log.error({ err }, 'cleanup failed'));
};
cleanup();
const hourly = setInterval(cleanup, HOUR_MS);

const shutdown = async (): Promise<void> => {
  clearInterval(hourly);
  await relay.stop();
  revocations.unsubscribe();
  await app.stop();
  await nc.drain();
  await db.$disconnect();
};
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void shutdown().then(() => process.exit(0)));
}

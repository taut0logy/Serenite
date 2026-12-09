import { randomUUID } from 'node:crypto';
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
import { parseSecrets } from './config.js';
import { registerHttp } from './http/app.js';
import { forwardTo } from './http/auth-routes.js';
import { restoreExpired } from './application/restore-expired.js';
import { createAdminDeps } from './infrastructure/admin-deps.js';
import { createAuditStore } from './infrastructure/prisma-audit-store.js';
import { startAuditConsumers } from './infrastructure/audit-consumer.js';
import { purgeAudit } from './application/purge-audit.js';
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

const secrets = parseSecrets(process.env);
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
const auditStore = createAuditStore(db);
const altcha = createAltcha(db, secrets.ALTCHA_HMAC_KEY);
const sealer = createAesKeySealer(env('KEY_ENCRYPTION_KEY_ID'), secrets.KEY_ENCRYPTION_KEY);
const auth = createAuth({
  db,
  clock,
  config: {
    baseURL: env('WEB_ORIGIN'),
    secret: secrets.BETTER_AUTH_SECRET,
    webOrigin: env('WEB_ORIGIN'),
    socialProviders: socialProviders(process.env),
  },
});
const adminDeps = createAdminDeps(db, auth, clock);

let auditReady: () => Promise<boolean> = () => Promise.resolve(false);
await ensureKitSchema(db);
const app = await createService({
  name: 'auth',
  publicPort: PUBLIC_PORT,
  internalPort: 4011,
  logger: log,
  readiness: [dbReady(db), natsReady(nats), () => auditReady()],
  sensitiveRoutes: ['/v1/auth'],
});
userAuth(
  app.public,
  createUserTokenVerifier({
    keys: createRemoteJWKSet(new URL(`http://127.0.0.1:${PUBLIC_PORT}/v1/auth/jwks`)),
    denylist,
  }),
);
registerHttp(app.public, {
  forward: forwardTo(auth),
  altcha,
  hashPassword: async (p) => (await auth.$context).password.hash(p),
  reauthState: createReauthState(auth, db),
  clock,
  keyVault: {
    vault: createKeyVault(db),
    sealer,
    sessionStart: createSessionStart(db),
    clock,
  },
  audit: { store: auditStore, clock },
  adminUsers: adminDeps,
  sql: db,
});
await app.start();

const nc = await nats;
const relay = startOutboxRelay({ db, js: jetstream(nc), log, pollMs: 200 });
const revocations = subscribeRevocations(nc, denylist, log);
const auditConsumers = await startAuditConsumers({ js: jetstream(nc), db, log });
auditReady = () => auditConsumers.ready();
const outbox = transactionalOutbox(db);
const users = createUserPurge(outbox.db);
const cleanup = (): void => {
  Promise.all([
    purgeUnverified({ users, events: outbox.events, clock }, { olderThanHours: 48 }),
    altcha.prune(),
    purgeAudit({ store: auditStore, clock }),
    restoreExpired(adminDeps, randomUUID()),
  ]).catch((err: unknown) => log.error({ err }, 'cleanup failed'));
};
cleanup();
const hourly = setInterval(cleanup, HOUR_MS);

const shutdown = async (): Promise<void> => {
  clearInterval(hourly);
  await relay.stop();
  await auditConsumers.stop();
  revocations.unsubscribe();
  await app.stop();
  await nc.drain();
  await db.$disconnect();
};
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void shutdown().then(() => process.exit(0)));
}

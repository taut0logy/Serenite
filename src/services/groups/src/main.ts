import { jetstream } from '@nats-io/jetstream';
import { newEventId } from '@serenite/contracts';
import {
  connectNats,
  createLogger,
  createService,
  createServiceTokenVerifier,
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
import { registerHttp } from './http/app.js';
import { registerInternalRoutes } from './http/internal-routes.js';
import { startAuthConsumers } from './infrastructure/auth-consumers.js';
import { startMeetConsumers } from './infrastructure/meet-consumers.js';
import { startProposalConsumer } from './infrastructure/proposal-consumer.js';
import { createPrisma, type Db, type Tx } from './infrastructure/prisma.js';
import type { JoinTokenDeps, SupportDeps } from './application/ports.js';
import { createGroupStore } from './infrastructure/prisma-group-store.js';
import { createTokenSigner } from './infrastructure/jose-token-signer.js';
import { createMembershipStore } from './infrastructure/prisma-membership-store.js';
import { createEligibilityClient } from './infrastructure/profile-eligibility-client.js';
import { createSuggestionStore } from './infrastructure/prisma-suggestion-store.js';
import { createSupportStore } from './infrastructure/prisma-support-store.js';
import { startCompanionRiskConsumer } from './infrastructure/companion-risk-consumer.js';
import { startRiskConsumer } from './infrastructure/risk-consumer.js';
import { createOccurrenceStore } from './infrastructure/prisma-occurrence-store.js';
import { startTickConsumer } from './infrastructure/tick-consumer.js';
import { createTokenIssuing } from './infrastructure/token-log.js';
import { createUserDirectory } from './infrastructure/prisma-user-directory.js';
import { requiredEnv } from './infrastructure/required-env.js';
import { loadSigningKey } from './infrastructure/signing-key.js';

const log = createLogger({ service: 'groups', level: process.env['LOG_LEVEL'] ?? 'info' });
const db = createPrisma(requiredEnv(process.env, 'DATABASE_URL'));
const nats = connectNats({
  servers: requiredEnv(process.env, 'NATS_URL'),
  user: 'groups',
  pass: requiredEnv(process.env, 'NATS_PASSWORD'),
  service: 'groups',
});
const denylist = new SessionDenylist();
const signing = await loadSigningKey(process.env);

let consumerReady: ReadinessCheck = () => Promise.resolve(false);

const app = await createService({
  name: 'groups',
  publicPort: 4040,
  internalPort: 4041,
  logger: log,
  readiness: [dbReady(db), natsReady(nats), () => consumerReady()],
  sensitiveRoutes: ['/v1/groups/support'],
});
userAuth(
  app.public,
  createUserTokenVerifier({
    keys: createRemoteJWKSet(new URL(requiredEnv(process.env, 'AUTH_JWKS_URL'))),
    denylist,
  }),
);
const groupDeps = (tx: Db | Tx = db): JoinTokenDeps => ({
  groups: createGroupStore(tx),
  directory: createUserDirectory(tx),
  memberships: createMembershipStore(tx),
  suggestions: createSuggestionStore(tx),
  occurrences: createOccurrenceStore(tx),
  eligibility: createEligibilityClient({
    baseUrl: requiredEnv(process.env, 'PROFILE_INTERNAL_URL'),
    privateKey: signing.privateKey,
    kid: signing.kid,
  }),
  signer: createTokenSigner(signing),
  issuing: createTokenIssuing(tx),
  clock: () => new Date(),
  newId: newEventId,
});
const supportDeps = (tx: Db | Tx = db): SupportDeps => ({
  support: createSupportStore(tx),
  suggestions: createSuggestionStore(tx),
  directory: createUserDirectory(tx),
  clock: () => new Date(),
  newId: newEventId,
});
registerHttp(app.public, {
  groups: groupDeps(),
  tokens: groupDeps(),
  support: supportDeps(),
  sql: db,
});
const profileJwks = process.env['PROFILE_JWKS_URL'];
registerInternalRoutes(app.internal, {
  publicJwk: signing.publicJwk,
  groups: groupDeps(),
  verify: createServiceTokenVerifier({
    audience: 'groups',
    trusted: profileJwks ? { profile: createRemoteJWKSet(new URL(profileJwks)) } : {},
  }),
});
await app.start();
await ensureKitSchema(db);

const nc = await nats;
const relay = startOutboxRelay({ db, js: jetstream(nc), log, pollMs: 200 });
const consumers = await startAuthConsumers({ js: jetstream(nc), db, log });
const ticks = await startTickConsumer({ js: jetstream(nc), db, log, deps: groupDeps });
const proposals = await startProposalConsumer({ js: jetstream(nc), db, log });
const meets = await startMeetConsumers({ js: jetstream(nc), db, log });
const risks = await startRiskConsumer({ js: jetstream(nc), db, log, deps: supportDeps });
const companionRisks = await startCompanionRiskConsumer({
  js: jetstream(nc),
  db,
  log,
  deps: supportDeps,
});
consumerReady = async () =>
  (await consumers.ready()) &&
  (await ticks.ready()) &&
  (await risks.ready()) &&
  (await companionRisks.ready()) &&
  (await meets.ready()) &&
  (await proposals.ready());
const revocations = subscribeRevocations(nc, denylist, log);

const shutdown = async (): Promise<void> => {
  await meets.stop();
  await companionRisks.stop();
  await risks.stop();
  await ticks.stop();
  await consumers.stop();
  await proposals.stop();
  await relay.stop();
  revocations.unsubscribe();
  await app.stop();
  await nc.drain();
  await db.$disconnect();
};
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void shutdown().then(() => process.exit(0)));
}

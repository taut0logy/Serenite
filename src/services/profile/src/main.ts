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
import {
  createAssessmentStore,
  createEligibilitySource,
} from './infrastructure/assessment-store.js';
import { createAssessmentReader } from './infrastructure/assessment-reader.js';
import { createConsentStore } from './infrastructure/prisma-consent-store.js';
import { createResearchConsentStore } from './infrastructure/prisma-research-consent-store.js';
import { createContributionStore } from './infrastructure/prisma-contribution-store.js';
import {
  classifierFromEnv,
  createClassifier,
} from './infrastructure/openai-compatible-classifier.js';
import { createDraftStore } from './infrastructure/draft-store.js';
import { startUserDeletedConsumer } from './infrastructure/user-deleted-consumer.js';
import { requiredEnv } from './infrastructure/required-env.js';
import { createPrisma } from './infrastructure/prisma.js';
import { createAdminAuditSink } from './infrastructure/admin-audit-sink.js';
import { createFacilitatesClient } from './infrastructure/groups-facilitates-client.js';
import { loadSigningKey } from './infrastructure/signing-key.js';

const log = createLogger({ service: 'profile', level: process.env['LOG_LEVEL'] ?? 'info' });
const db = createPrisma(requiredEnv(process.env, 'DATABASE_URL'));
const nats = connectNats({
  servers: requiredEnv(process.env, 'NATS_URL'),
  user: 'profile',
  pass: requiredEnv(process.env, 'NATS_PASSWORD'),
  service: 'profile',
});
const denylist = new SessionDenylist();
const signing = await loadSigningKey(process.env);
const clock = () => new Date();
// Until groups publishes keys (M3) the trust map is empty and every internal call is 401.
const groupsJwks = process.env['GROUPS_JWKS_URL'];

let consumerReady: ReadinessCheck = () => Promise.resolve(false);

const app = await createService({
  name: 'profile',
  publicPort: 4030,
  internalPort: 4031,
  logger: log,
  readiness: [dbReady(db), natsReady(nats), () => consumerReady()],
  sensitiveRoutes: ['/v1/profile'],
});
userAuth(
  app.public,
  createUserTokenVerifier({
    keys: createRemoteJWKSet(new URL(requiredEnv(process.env, 'AUTH_JWKS_URL'))),
    denylist,
  }),
);
registerHttp(app.public, {
  submit: { store: createAssessmentStore(db), clock, newId: newEventId },
  reads: {
    reader: createAssessmentReader(db),
    clock,
    history: {
      facilitates: createFacilitatesClient({
        baseUrl: requiredEnv(process.env, 'GROUPS_INTERNAL_URL'),
        privateKey: signing.privateKey,
        kid: signing.kid,
        log,
      }),
      audit: createAdminAuditSink(db),
    },
  },
  drafts: { drafts: createDraftStore(db), clock },
  calibration: {
    consents: createConsentStore(db),
    contributions: createContributionStore(db),
    clock,
  },
  research: { consents: createResearchConsentStore(db), clock },
  classify: { classifier: createClassifier(classifierFromEnv(process.env, log), log) },
  sql: db,
});
registerInternalRoutes(app.internal, {
  publicJwk: signing.publicJwk,
  source: createEligibilitySource(db),
  clock,
  verify: createServiceTokenVerifier({
    audience: 'profile',
    trusted: groupsJwks ? { groups: createRemoteJWKSet(new URL(groupsJwks)) } : {},
  }),
});
await app.start();
await ensureKitSchema(db);

const nc = await nats;
const relay = startOutboxRelay({ db, js: jetstream(nc), log, pollMs: 200 });
const purges = await startUserDeletedConsumer({ js: jetstream(nc), db, log });
consumerReady = purges.ready;
const revocations = subscribeRevocations(nc, denylist, log);

const shutdown = async (): Promise<void> => {
  await purges.stop();
  await relay.stop();
  revocations.unsubscribe();
  await app.stop();
  await nc.drain();
  await db.$disconnect();
};
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void shutdown().then(() => process.exit(0)));
}

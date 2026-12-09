import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { AckPolicy, jetstream, jetstreamManager, type JetStreamClient } from '@nats-io/jetstream';
import { connect } from '@nats-io/transport-node';
import { PARAMETER_SET_ID, PRIORITIES } from '@serenite/assessment-banks';
import { buildEnvelope, newEventId, UserDeleted } from '@serenite/contracts';
import {
  connectNats,
  createLogger,
  createService,
  createServiceTokenVerifier,
  createUserTokenVerifier,
  ensureKitSchema,
  signServiceToken,
  startOutboxRelay,
  userAuth,
} from '@serenite/service-kit';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type CryptoKey } from 'jose';
import pg from 'pg';
import { registerHttp } from '../../src/http/app.js';
import { registerInternalRoutes } from '../../src/http/internal-routes.js';
import { createAssessmentReader } from '../../src/infrastructure/assessment-reader.js';
import { createDraftStore } from '../../src/infrastructure/draft-store.js';
import { startUserDeletedConsumer } from '../../src/infrastructure/user-deleted-consumer.js';
import {
  createAssessmentStore,
  createEligibilitySource,
} from '../../src/infrastructure/assessment-store.js';
import { createConsentStore } from '../../src/infrastructure/prisma-consent-store.js';
import { createResearchConsentStore } from '../../src/infrastructure/prisma-research-consent-store.js';
import { createContributionStore } from '../../src/infrastructure/prisma-contribution-store.js';
import {
  createClassifier,
  type ClassifierConfig,
} from '../../src/infrastructure/openai-compatible-classifier.js';
import { createAdminAuditSink } from '../../src/infrastructure/admin-audit-sink.js';
import { GroupsUnavailableError, type FacilitatesCheck } from '../../src/application/ports.js';
import { createPrisma } from '../../src/infrastructure/prisma.js';

process.loadEnvFile(
  fileURLToPath(new URL('../../../../../infra/compose/.env.dev', import.meta.url)),
);
const worktreeTag = createHash('sha1')
  .update(fileURLToPath(import.meta.url))
  .digest('hex')
  .slice(0, 6);
const env = (key: string): string => process.env[key] ?? '';
const server = `postgres://postgres:${env('POSTGRES_PASSWORD')}@${env('PG_HOST')}:5432`;

async function asSuperuser(db: string, ...sql: string[]): Promise<void> {
  const client = new pg.Client({ connectionString: `${server}/${db}` });
  await client.connect();
  for (const q of sql) await client.query(q);
  await client.end();
}

export async function waitFor(cond: () => Promise<boolean>, timeoutMs = 10_000): Promise<void> {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (await cond()) return;
    await sleep(25);
  }
  throw new Error('timeout');
}

export const validBody = (over: Record<string, unknown> = {}) => {
  const est = { theta: 0.1, se: 0.4 };
  return {
    sittingId: randomUUID(),
    parameterSetId: PARAMETER_SET_ID,
    thetas: { depression: est, anxiety: est, sleep: est, social: est, selfWorth: est },
    anchors: { phq9Raw: 12, gad7Raw: 4, pcptsd5Raw: null, phq9Item9: 0 },
    traumaExposed: false,
    priorities: [...PRIORITIES],
    freeTextRiskDetected: false,
    qualityFlagged: false,
    claimedBand: 'MODERATE',
    responses: 'AAECAwQFBgc',
    ...over,
  };
};

export const facilitation = {
  pairs: new Set<string>(),
  down: false,
};

const fakeGroups: FacilitatesCheck = {
  facilitates: (facilitatorId, memberId) => {
    if (facilitation.down) return Promise.reject(new GroupsUnavailableError());
    return Promise.resolve(facilitation.pairs.has(`${facilitatorId}:${memberId}`));
  },
};

export async function startProfile(name: string, classifier: ClassifierConfig | null = null) {
  const dbName = `${name}_${worktreeTag}`;
  await asSuperuser(
    'postgres',
    `drop database if exists ${dbName} with (force)`,
    `create database ${dbName}`,
  );
  const dbUrl = `${server}/${dbName}`;
  execFileSync(
    process.execPath,
    [fileURLToPath(import.meta.resolve('prisma/build/index.js')), 'migrate', 'deploy'],
    {
      cwd: fileURLToPath(new URL('../..', import.meta.url)),
      env: { ...process.env, DATABASE_URL: dbUrl },
      stdio: 'pipe',
    },
  );
  const db = createPrisma(dbUrl);
  await ensureKitSchema(db);
  const logs: string[] = [];
  const log = createLogger({
    service: 'profile',
    level: 'debug',
    destination: { write: (line: string) => void logs.push(line) },
  });

  const nc = await connectNats({
    servers: env('NATS_URL'),
    user: 'profile',
    pass: env('NATS_PROFILE_PASSWORD'),
    service: 'profile',
  });
  const published: Array<[string, number]> = [];
  const js = jetstream(nc);
  const recording = {
    publish: async (...args: Parameters<JetStreamClient['publish']>) => {
      const ack = await js.publish(...args);
      published.push([ack.stream, ack.seq]);
      return ack;
    },
  } as JetStreamClient;
  const relay = startOutboxRelay({ db, js: recording, log, pollMs: 100 });

  const pair = await generateKeyPair('EdDSA');
  const keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(pair.publicKey)), kid: 'k1' }] });
  const privateKey: CryptoKey = pair.privateKey;

  const app = await createService({
    name: 'profile',
    publicPort: 0,
    internalPort: 0,
    logger: log,
    sensitiveRoutes: ['/v1/profile'],
  });
  userAuth(app.public, createUserTokenVerifier({ keys }));
  const clock = () => new Date();
  registerHttp(app.public, {
    submit: { store: createAssessmentStore(db), clock, newId: newEventId },
    reads: {
      reader: createAssessmentReader(db),
      clock,
      history: { facilitates: fakeGroups, audit: createAdminAuditSink(db) },
    },
    drafts: { drafts: createDraftStore(db), clock },
    calibration: {
      consents: createConsentStore(db),
      contributions: createContributionStore(db),
      clock,
    },
    research: { consents: createResearchConsentStore(db), clock },
    classify: { classifier: createClassifier(classifier, log) },
    sql: db,
  });
  registerInternalRoutes(app.internal, {
    publicJwk: { ...(await exportJWK(pair.publicKey)), kid: 'k1' },
    source: createEligibilitySource(db),
    clock,
    verify: createServiceTokenVerifier({
      audience: 'profile',
      trusted: { groups: keys, notify: keys },
    }),
  });
  await app.start();
  const port = (server: typeof app.public) => (server.server.address() as AddressInfo).port;
  const base = `http://127.0.0.1:${port(app.public)}`;
  const internalBase = `http://127.0.0.1:${port(app.internal)}`;

  const userToken = (userId: string): Promise<string> =>
    new SignJWT({
      sid: `s-${userId}`,
      roles: ['user'],
      auth_time: Math.floor(Date.now() / 1000),
      amr: ['pwd'],
    })
      .setProtectedHeader({ alg: 'EdDSA', kid: 'k1' })
      .setSubject(userId)
      .setIssuer('auth')
      .setAudience('serenite-api')
      .setIssuedAt()
      .setExpirationTime('10m')
      .sign(privateKey);

  const roleToken = (userId: string, roles: string[]): Promise<string> =>
    new SignJWT({
      sid: `s-${userId}`,
      roles,
      auth_time: Math.floor(Date.now() / 1000),
      amr: ['pwd'],
    })
      .setProtectedHeader({ alg: 'EdDSA', kid: 'k1' })
      .setSubject(userId)
      .setIssuer('auth')
      .setAudience('serenite-api')
      .setIssuedAt()
      .setExpirationTime('10m')
      .sign(privateKey);

  const serviceToken = (issuer: string): Promise<string> =>
    signServiceToken({ issuer, audience: 'profile', privateKey, kid: 'k1' });

  const submit = async (
    userId: string,
    body: unknown,
    key: string = randomUUID(),
  ): Promise<Response> =>
    fetch(`${base}/v1/profile/assessments`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'idempotency-key': key,
        authorization: `Bearer ${await userToken(userId)}`,
      },
      body: JSON.stringify(body),
    });

  // The service's own durable is permission-pinned, so the test consumes through admin.
  const admin = await connect({
    servers: env('NATS_URL'),
    user: 'admin',
    pass: env('NATS_ADMIN_PASSWORD'),
  });
  const jsm = await jetstreamManager(admin);
  const durable = `${dbName}_user_deleted`;
  await jsm.consumers.add('AUTH', {
    durable_name: durable,
    ack_policy: AckPolicy.Explicit,
    filter_subject: UserDeleted.type,
  });
  const purges = await startUserDeletedConsumer({ js: jetstream(admin), db, log, durable });
  const deletions: number[] = [];
  const deleted = async (envelope: ReturnType<typeof buildEnvelope>): Promise<void> => {
    const ack = await jetstream(admin).publish(UserDeleted.type, JSON.stringify(envelope), {
      msgID: randomUUID(),
    });
    deletions.push(ack.seq);
  };
  const userDeleted = (userId: string) =>
    buildEnvelope(UserDeleted, { subject: userId, aggregateVersion: 1, data: { userId } });

  const call = async (
    userId: string,
    method: string,
    path: string,
    body?: unknown,
  ): Promise<Response> =>
    fetch(`${base}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${await userToken(userId)}`,
        ...(body !== undefined && { 'content-type': 'application/json' }),
      },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });

  const eligibility = (userId: string, token?: string): Promise<Response> =>
    fetch(`${internalBase}/internal/users/${userId}/eligibility`, {
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });

  const events = (userId: string) =>
    db.$queryRawUnsafe<
      Array<{ type: string; subject: string; version: number; data: Record<string, unknown> }>
    >(
      `select type, subject, (envelope->>'aggregateVersion')::int as version, envelope->'data' as data
       from kit.outbox_event where subject = $1 order by created_at, id`,
      userId,
    );

  async function stop(): Promise<void> {
    await purges.stop();
    await relay.stop();
    await app.stop();
    await nc.drain();
    await db.$disconnect();
    await jsm.consumers.delete('AUTH', durable);
    for (const seq of deletions) await jsm.streams.deleteMessage('AUTH', seq).catch(() => false);
    for (const [stream, seq] of published) {
      await jsm.streams.deleteMessage(stream, seq).catch(() => false);
    }
    await admin.close();
    await asSuperuser('postgres', `drop database if exists ${dbName} with (force)`);
  }

  return {
    base,
    db,
    dbName,
    logs,
    submit,
    call,
    userToken,
    roleToken,
    deleted,
    userDeleted,
    eligibility,
    serviceToken,
    events,
    stop,
  };
}

export type Harness = Awaited<ReturnType<typeof startProfile>>;

import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import {
  AckPolicy,
  DeliverPolicy,
  jetstream,
  jetstreamManager,
  type JetStreamClient,
} from '@nats-io/jetstream';
import { connect } from '@nats-io/transport-node';
import {
  AttendanceRecorded,
  buildEnvelope,
  MeetingEnded,
  MeetingStarted,
  OccurrencesTick,
  newEventId,
  RematchProposed,
  RiskEscalated,
  RiskFlagged,
  SERVICE_POLICY,
  UserDeleted,
  UserRegistered,
  UserRestored,
  UserRolesChanged,
  UserSuspended,
  UserUpdated,
  type EventDef,
} from '@serenite/contracts';
import {
  connectNats,
  createLogger,
  createService,
  createServiceTokenVerifier,
  createUserTokenVerifier,
  signServiceToken,
  ensureKitSchema,
  startOutboxRelay,
  userAuth,
} from '@serenite/service-kit';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type CryptoKey } from 'jose';
import pg from 'pg';
import type { z } from 'zod';
import type { JoinTokenDeps, SupportDeps } from '../../src/application/ports.js';
import { registerHttp } from '../../src/http/app.js';
import { registerInternalRoutes } from '../../src/http/internal-routes.js';
import { startMeetConsumers } from '../../src/infrastructure/meet-consumers.js';
import { startProposalConsumer } from '../../src/infrastructure/proposal-consumer.js';
import { startAuthConsumers } from '../../src/infrastructure/auth-consumers.js';
import { createPrisma } from '../../src/infrastructure/prisma.js';
import { createGroupStore } from '../../src/infrastructure/prisma-group-store.js';
import { createTokenSigner } from '../../src/infrastructure/jose-token-signer.js';
import { createMembershipStore } from '../../src/infrastructure/prisma-membership-store.js';
import { createOccurrenceStore } from '../../src/infrastructure/prisma-occurrence-store.js';
import { createEligibilityClient } from '../../src/infrastructure/profile-eligibility-client.js';
import { createSuggestionStore } from '../../src/infrastructure/prisma-suggestion-store.js';
import { createSupportStore } from '../../src/infrastructure/prisma-support-store.js';
import { startCompanionRiskConsumer } from '../../src/infrastructure/companion-risk-consumer.js';
import { startRiskConsumer } from '../../src/infrastructure/risk-consumer.js';
import { startTickConsumer } from '../../src/infrastructure/tick-consumer.js';
import { createTokenIssuing } from '../../src/infrastructure/token-log.js';
import { createUserDirectory } from '../../src/infrastructure/prisma-user-directory.js';
import { startProfileStub } from './profile-stub.js';
import { DEV_SIGNING_KEY, loadSigningKey } from '../../src/infrastructure/signing-key.js';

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

export async function waitFor(cond: () => Promise<boolean>, timeoutMs = 30_000): Promise<void> {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (await cond()) return;
    await sleep(25);
  }
  throw new Error('timeout');
}

export const groupBody = (over: Record<string, unknown> = {}) => ({
  name: 'Evening Circle',
  description: 'A calm weekly space.',
  tags: ['calm'],
  seed: { depression: 1, anxiety: 0, trauma: -1, sleep: 0.5, social: 0, selfWorth: 0 },
  minBand: 'MILD',
  maxBand: 'MODERATE',
  capacity: 8,
  schedule: null,
  ...over,
});

export async function startGroups(name: string, { consumers: withConsumers = true } = {}) {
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
    service: 'groups',
    level: 'info',
    destination: { write: (line: string) => void logs.push(line) },
  });

  const nc = await connectNats({
    servers: env('NATS_URL'),
    user: 'groups',
    pass: env('NATS_GROUPS_PASSWORD'),
    service: 'groups',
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
  const signing = await loadSigningKey({ GROUPS_SIGNING_KEY: DEV_SIGNING_KEY });

  const profile = await startProfileStub(signing.publicJwk);
  const profilePair = await generateKeyPair('EdDSA');
  const profileJwk = await exportJWK(profilePair.publicKey);
  let frozen: Date | null = null;
  const clock = (): Date => frozen ?? new Date();
  const deps: JoinTokenDeps = {
    groups: createGroupStore(db),
    directory: createUserDirectory(db),
    memberships: createMembershipStore(db),
    suggestions: createSuggestionStore(db),
    occurrences: createOccurrenceStore(db),
    eligibility: createEligibilityClient({
      baseUrl: profile.url,
      privateKey: signing.privateKey,
      kid: signing.kid,
    }),
    signer: createTokenSigner(signing),
    issuing: createTokenIssuing(db),
    clock,
    newId: newEventId,
  };
  const supportDeps: SupportDeps = {
    support: createSupportStore(db),
    suggestions: deps.suggestions,
    directory: deps.directory,
    clock,
    newId: newEventId,
  };
  const app = await createService({
    name: 'groups',
    publicPort: 0,
    internalPort: 0,
    logger: log,
    sensitiveRoutes: ['/v1/groups/support'],
  });
  userAuth(app.public, createUserTokenVerifier({ keys }));
  registerHttp(app.public, { groups: deps, tokens: deps, support: supportDeps, sql: db });
  registerInternalRoutes(app.internal, {
    publicJwk: signing.publicJwk,
    groups: deps,
    verify: createServiceTokenVerifier({
      audience: 'groups',
      trusted: { profile: createLocalJWKSet({ keys: [{ ...profileJwk, kid: 'profile' }] }) },
    }),
  });
  await app.start();
  const port = (s: typeof app.public) => (s.server.address() as AddressInfo).port;
  const base = `http://127.0.0.1:${port(app.public)}`;
  const internalBase = `http://127.0.0.1:${port(app.internal)}`;

  // The service's own durables are permission-pinned, so the test consumes through admin.
  const admin = await connect({
    servers: env('NATS_URL'),
    user: 'admin',
    pass: env('NATS_ADMIN_PASSWORD'),
  });
  const jsm = await jetstreamManager(admin);
  const durable = (policyDurable: string): string => `${dbName}_${policyDurable}`;
  const made: Array<[string, string]> = [];
  for (const c of SERVICE_POLICY.groups.consume.filter(
    (c) =>
      withConsumers &&
      [
        UserRegistered,
        UserUpdated,
        UserRolesChanged,
        UserSuspended,
        UserRestored,
        UserDeleted,
        RematchProposed,
      ].some((def) => def.type === c.filter),
  )) {
    // A durable left by an aborted run would replay that run's events into this database.
    await jsm.consumers.delete(c.stream, durable(c.durable)).catch(() => false);
    await jsm.consumers.add(c.stream, {
      durable_name: durable(c.durable),
      ack_policy: AckPolicy.Explicit,
      deliver_policy: DeliverPolicy.New,
      filter_subject: c.filter,
    });
    made.push([c.stream, durable(c.durable)]);
  }
  const consumers =
    withConsumers && (await startAuthConsumers({ js: jetstream(admin), db, log, durable }));
  const proposals =
    withConsumers && (await startProposalConsumer({ js: jetstream(admin), db, log, durable }));

  const tickDurable = durable('groups-occurrence-tick');
  const tickPolicy = SERVICE_POLICY.groups.consume.find((c) => c.filter === OccurrencesTick.type)!;
  await jsm.consumers.delete(tickPolicy.stream, tickDurable).catch(() => false);
  await jsm.consumers.add(tickPolicy.stream, {
    durable_name: tickDurable,
    ack_policy: AckPolicy.Explicit,
    filter_subject: tickPolicy.filter,
    deliver_policy: DeliverPolicy.New,
  });
  made.push([tickPolicy.stream, tickDurable]);
  const ticks = await startTickConsumer({
    js: jetstream(admin),
    db,
    log,
    deps: () => deps,
    durable,
  });

  const riskPolicy = SERVICE_POLICY.groups.consume.find((c) => c.filter === RiskEscalated.type)!;
  const riskDurable = durable(riskPolicy.durable);
  await jsm.consumers.delete(riskPolicy.stream, riskDurable).catch(() => false);
  await jsm.consumers.add(riskPolicy.stream, {
    durable_name: riskDurable,
    ack_policy: AckPolicy.Explicit,
    filter_subject: riskPolicy.filter,
    deliver_policy: DeliverPolicy.New,
  });
  made.push([riskPolicy.stream, riskDurable]);
  const risks = await startRiskConsumer({
    js: jetstream(admin),
    db,
    log,
    deps: (tx) => ({
      ...supportDeps,
      support: createSupportStore(tx),
      suggestions: createSuggestionStore(tx),
    }),
    durable,
  });

  const flagPolicy = SERVICE_POLICY.groups.consume.find((c) => c.filter === RiskFlagged.type)!;
  const flagDurable = durable(flagPolicy.durable);
  await jsm.consumers.delete(flagPolicy.stream, flagDurable).catch(() => false);
  await jsm.consumers.add(flagPolicy.stream, {
    durable_name: flagDurable,
    ack_policy: AckPolicy.Explicit,
    filter_subject: flagPolicy.filter,
    deliver_policy: DeliverPolicy.New,
  });
  made.push([flagPolicy.stream, flagDurable]);
  const companionRisks = await startCompanionRiskConsumer({
    js: jetstream(admin),
    db,
    log,
    deps: (tx) => ({
      ...supportDeps,
      support: createSupportStore(tx),
      suggestions: createSuggestionStore(tx),
    }),
    durable,
  });

  const meetPolicies = SERVICE_POLICY.groups.consume.filter((c) =>
    [MeetingStarted, MeetingEnded, AttendanceRecorded].some((def) => def.type === c.filter),
  );
  for (const c of meetPolicies) {
    await jsm.consumers.delete(c.stream, durable(c.durable)).catch(() => false);
    await jsm.consumers.add(c.stream, {
      durable_name: durable(c.durable),
      ack_policy: AckPolicy.Explicit,
      filter_subject: c.filter,
      deliver_policy: DeliverPolicy.New,
    });
    made.push([c.stream, durable(c.durable)]);
  }
  const meetConsumers = await startMeetConsumers({ js: jetstream(admin), db, log, durable });

  const authSeqs: number[] = [];
  const meetSeqs: number[] = [];
  const matcherSeqs: number[] = [];
  const riskSeqs: number[] = [];
  const flagSeqs: number[] = [];
  const tickSeqs: number[] = [];
  const publish = async <T>(
    def: EventDef<T>,
    userId: string,
    aggregateVersion: number,
    data: T,
  ) => {
    const envelope = buildEnvelope(def, { subject: userId, aggregateVersion, data });
    const ack = await jetstream(admin).publish(def.type, JSON.stringify(envelope), {
      msgID: randomUUID(),
    });
    authSeqs.push(ack.seq);
    return envelope;
  };
  const propose = async (data: z.infer<typeof RematchProposed.data>) => {
    const envelope = buildEnvelope(RematchProposed, {
      subject: data.userId,
      aggregateVersion: 1,
      data,
    });
    const ack = await jetstream(admin).publish(RematchProposed.type, JSON.stringify(envelope), {
      msgID: randomUUID(),
    });
    matcherSeqs.push(ack.seq);
    return envelope;
  };
  const escalate = async (userId: string, escalatedAt = new Date().toISOString()) => {
    const envelope = buildEnvelope(RiskEscalated, {
      subject: userId,
      aggregateVersion: Date.now(),
      data: { userId, assessmentId: randomUUID(), reason: 'direct', escalatedAt },
    });
    const ack = await jetstream(admin).publish(RiskEscalated.type, JSON.stringify(envelope), {
      msgID: randomUUID(),
    });
    riskSeqs.push(ack.seq);
    return envelope;
  };
  const flag = async (userId: string, level: number, at = new Date().toISOString()) => {
    const envelope = buildEnvelope(RiskFlagged, {
      subject: userId,
      aggregateVersion: Date.now(),
      data: { userId, level, at },
    });
    const ack = await jetstream(admin).publish(RiskFlagged.type, JSON.stringify(envelope), {
      msgID: randomUUID(),
    });
    flagSeqs.push(ack.seq);
    return envelope;
  };
  const meet = async <T>(def: EventDef<T>, subject: string, aggregateVersion: number, data: T) => {
    const envelope = buildEnvelope(def, { subject, aggregateVersion, data });
    const ack = await jetstream(admin).publish(def.type, JSON.stringify(envelope), {
      msgID: randomUUID(),
    });
    meetSeqs.push(ack.seq);
    return envelope;
  };
  const tick = async (): Promise<void> => {
    const envelope = buildEnvelope(OccurrencesTick, {
      subject: 'tick',
      aggregateVersion: Date.now(),
      data: { at: new Date().toISOString() },
    });
    const ack = await jetstream(admin).publish(OccurrencesTick.type, JSON.stringify(envelope), {
      msgID: randomUUID(),
    });
    tickSeqs.push(ack.seq);
  };
  const register = (userId: string, fullName: string, version = 1) =>
    publish(UserRegistered, userId, version, {
      userId,
      name: fullName,
      email: `${userId}@example.test`,
    });
  const rename = (userId: string, fullName: string, version: number) =>
    publish(UserUpdated, userId, version, { userId, name: fullName, image: null });
  const setRoles = (userId: string, roles: string[], version: number) =>
    publish(UserRolesChanged, userId, version, { userId, roles });
  const setSuspended = (userId: string, suspended: boolean, version: number) =>
    suspended
      ? publish(UserSuspended, userId, version, { userId })
      : publish(UserRestored, userId, version, { userId });
  const remove = (userId: string, version = 1) => publish(UserDeleted, userId, version, { userId });

  const token = (userId: string, roles: string[], claims: Record<string, unknown> = {}) =>
    new SignJWT({
      sid: `s-${userId}`,
      roles,
      auth_time: Math.floor(Date.now() / 1000),
      amr: roles.includes('admin') ? ['pwd', 'otp'] : ['pwd'],
      ...claims,
    })
      .setProtectedHeader({ alg: 'EdDSA', kid: 'k1' })
      .setSubject(userId)
      .setIssuer('auth')
      .setAudience('serenite-api')
      .setIssuedAt()
      .setExpirationTime('10m')
      .sign(privateKey);

  const call = async (
    roles: string[],
    method: string,
    path: string,
    body?: unknown,
    userId = `user-${randomUUID()}`,
    extraHeaders: Record<string, string> = {},
    claims: Record<string, unknown> = {},
  ): Promise<Response> =>
    fetch(`${base}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${await token(userId, roles, claims)}`,
        ...(body !== undefined && { 'content-type': 'application/json' }),
        ...(method !== 'GET' && { 'idempotency-key': randomUUID() }),
        ...extraHeaders,
      },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
  const admin$ = (method: string, path: string, body?: unknown) =>
    call(['admin'], method, path, body);

  const rows = (subject: string, audit: boolean) =>
    db.$queryRawUnsafe<
      Array<{ type: string; subject: string; version: number; data: Record<string, unknown> }>
    >(
      `select type, subject, (envelope->>'aggregateVersion')::float8 as version, envelope->'data' as data
       from kit.outbox_event where subject = $1 and (type = 'groups.admin.action.v1') = $2
       order by created_at, id`,
      subject,
      audit,
    );
  const events = (subject: string) => rows(subject, false);
  const audits = (subject: string) => rows(subject, true);

  const count = async (sql: string, ...args: unknown[]): Promise<number> =>
    Number((await db.$queryRawUnsafe<Array<{ n: bigint }>>(sql, ...args))[0]!.n);

  async function stop(): Promise<void> {
    await meetConsumers.stop();
    await companionRisks.stop();
    await risks.stop();
    await ticks.stop();
    if (consumers) await consumers.stop();
    if (proposals) await proposals.stop();
    await relay.stop();
    await app.stop();
    await profile.stop();
    await nc.drain();
    await db.$disconnect();
    for (const [stream, d] of made) await jsm.consumers.delete(stream, d);
    for (const seq of authSeqs) await jsm.streams.deleteMessage('AUTH', seq).catch(() => false);
    for (const seq of matcherSeqs)
      await jsm.streams.deleteMessage('MATCHER', seq).catch(() => false);
    for (const seq of meetSeqs) await jsm.streams.deleteMessage('MEET', seq).catch(() => false);
    for (const seq of riskSeqs) await jsm.streams.deleteMessage('PROFILE', seq).catch(() => false);
    for (const seq of flagSeqs)
      await jsm.streams.deleteMessage('ASSISTANT', seq).catch(() => false);
    for (const seq of tickSeqs)
      await jsm.streams.deleteMessage('SCHEDULER', seq).catch(() => false);
    for (const [stream, seq] of published) {
      await jsm.streams.deleteMessage(stream, seq).catch(() => false);
    }
    await admin.close();
    await asSuperuser('postgres', `drop database if exists ${dbName} with (force)`);
  }

  return {
    db,
    base,
    internalBase,
    deps,
    serviceToken: async (issuer: string) =>
      signServiceToken({
        issuer,
        audience: 'groups',
        privateKey: profilePair.privateKey,
        kid: 'profile',
      }),
    profile,
    setNow: (at: Date | null) => void (frozen = at),
    logs,
    tick,
    escalate,
    flag,
    meet,
    call,
    token,
    admin$,
    register,
    setSuspended,
    rename,
    setRoles,
    remove,
    propose,
    events,
    audits,
    count,
    stop,
  };
}

export type Harness = Awaited<ReturnType<typeof startGroups>>;

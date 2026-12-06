import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import {
  AckPolicy,
  DeliverPolicy,
  jetstream,
  jetstreamManager,
  type JetStreamClient,
} from '@nats-io/jetstream';
import { connect } from '@nats-io/transport-node';
import {
  buildEnvelope,
  newEventId,
  RematchResolved,
  RematchTick,
  SERVICE_POLICY,
  type EventDef,
  type EventEnvelope,
} from '@serenite/contracts';
import {
  connectNats,
  createLogger,
  createService,
  createUserTokenVerifier,
  ensureKitSchema,
  startOutboxRelay,
  userAuth,
} from '@serenite/service-kit';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type CryptoKey } from 'jose';
import pg from 'pg';
import { parseConfig } from '../../src/config.js';
import { registerHttp } from '../../src/http/app.js';
import { startConsumers } from '../../src/infrastructure/consumers.js';
import { createPrisma } from '../../src/infrastructure/prisma.js';
import { createRecommendationSource } from '../../src/infrastructure/prisma-projections.js';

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

const handled = [
  'profile.assessment.completed.v1',
  'groups.group.changed.v1',
  'groups.membership.joined.v1',
  'groups.membership.left.v1',
  'auth.user.deleted.v1',
  RematchResolved.type,
  RematchTick.type,
];

export async function startMatcher(name: string) {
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
    service: 'matcher',
    level: 'debug',
    destination: { write: (line: string) => void logs.push(line) },
  });

  const nc = await connectNats({
    servers: env('NATS_URL'),
    user: 'matcher',
    pass: env('NATS_MATCHER_PASSWORD'),
    service: 'matcher',
  });
  const published: Array<[string, number]> = [];
  const js = jetstream(nc);
  // Records what the relay published so the shared streams can be cleaned afterwards.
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
    name: 'matcher',
    publicPort: 0,
    internalPort: 0,
    logger: log,
    sensitiveRoutes: ['/v1/recommendations'],
  });
  userAuth(app.public, createUserTokenVerifier({ keys }));
  registerHttp(app.public, {
    source: createRecommendationSource(db),
    clock: () => new Date(),
    riskHoldDays: 7,
  });
  await app.start();
  const base = `http://127.0.0.1:${(app.public.server.address() as AddressInfo).port}`;

  // The service's own durables are permission-pinned, so the test consumes through admin.
  const admin = await connect({
    servers: env('NATS_URL'),
    user: 'admin',
    pass: env('NATS_ADMIN_PASSWORD'),
  });
  const adminJs = jetstream(admin);
  const jsm = await jetstreamManager(admin);
  const durables: Record<string, string> = {};
  for (const type of handled) {
    const policy = SERVICE_POLICY.matcher.consume.find((c) => c.filter === type)!;
    durables[type] = `${dbName}_${policy.durable}`;
    await jsm.consumers.add(policy.stream, {
      durable_name: durables[type],
      ack_policy: AckPolicy.Explicit,
      filter_subject: type,
      deliver_policy: DeliverPolicy.New,
    });
  }
  // Fixed once a test moves time; real time before that.
  let fixed: Date | null = null;
  const clock = (): Date => fixed ?? new Date();
  const advance = (ms: number): void => void (fixed = new Date(clock().getTime() + ms));
  const consumers = await startConsumers({
    js: adminJs,
    db,
    log,
    config: parseConfig({}),
    clock,
    durables,
  });

  const sent: Array<[string, number]> = [];
  async function sendRaw<T>(def: EventDef<T>, envelope: EventEnvelope<T>): Promise<void> {
    const ack = await adminJs.publish(def.type, JSON.stringify(envelope), { msgID: randomUUID() });
    sent.push([ack.stream, ack.seq]);
  }
  async function send<T>(
    def: EventDef<T>,
    args: { subject: string; aggregateVersion: number; data: T },
  ): Promise<EventEnvelope<T>> {
    const envelope = buildEnvelope(def, args);
    await sendRaw(def, envelope);
    return envelope;
  }
  const processed = (id: string) =>
    waitFor(
      async () =>
        (
          await db.$queryRawUnsafe<unknown[]>(
            'select 1 from kit.processed_event where event_id = $1::uuid',
            id,
          )
        ).length > 0,
    );
  const sendAndWait = async <T>(
    def: EventDef<T>,
    args: { subject: string; aggregateVersion: number; data: T },
  ): Promise<EventEnvelope<T>> => {
    const envelope = await send(def, args);
    await processed(envelope.id);
    return envelope;
  };

  const userToken = (userId: string): Promise<string> =>
    new SignJWT({ sid: `s-${userId}`, roles: ['user'] })
      .setProtectedHeader({ alg: 'EdDSA', kid: 'k1' })
      .setSubject(userId)
      .setIssuer('auth')
      .setAudience('serenite-api')
      .setIssuedAt()
      .setExpirationTime('10m')
      .sign(privateKey);

  const recommendations = async (userId: string) => {
    const res = await fetch(`${base}/v1/recommendations`, {
      headers: { authorization: `Bearer ${await userToken(userId)}` },
    });
    return {
      status: res.status,
      body: (await res.json()) as {
        status: string;
        items: Array<{ groupId: string; score: number; reasons: string[] }>;
      },
    };
  };

  const n = async (sql: string, ...args: unknown[]): Promise<number> =>
    Number((await db.$queryRawUnsafe<Array<{ n: bigint }>>(sql, ...args))[0]!.n);
  const reset = async (): Promise<void> => {
    fixed = null;
    await db.$executeRawUnsafe(
      'truncate user_profile, group_profile, membership, rematch_proposal, rematch_cooldown',
    );
  };

  async function stop(): Promise<void> {
    await consumers.stop();
    await relay.stop();
    await app.stop();
    await nc.drain();
    await db.$disconnect();
    for (const [type, durable] of Object.entries(durables)) {
      const stream = SERVICE_POLICY.matcher.consume.find((c) => c.filter === type)!.stream;
      await jsm.consumers.delete(stream, durable);
    }
    for (const [stream, seq] of [...sent, ...published]) {
      await jsm.streams.deleteMessage(stream, seq).catch(() => false);
    }
    await admin.close();
    await asSuperuser('postgres', `drop database if exists ${dbName} with (force)`);
  }

  return {
    base,
    db,
    logs,
    send,
    sendRaw,
    sendAndWait,
    processed,
    recommendations,
    n,
    reset,
    clock,
    advance,
    stop,
  };
}

export type Harness = Awaited<ReturnType<typeof startMatcher>>;

export const newId = (prefix: string): string => `${prefix}-${newEventId()}`;

export const DAY = 86_400_000;
const iso = (d: Date): string => d.toISOString();

export const completedData = (
  userId: string,
  over: { thetas?: Record<string, number>; escalated?: boolean; at?: Date; band?: string } = {},
) => ({
  userId,
  assessmentId: newId('a'),
  parameterSetId: 'p1',
  completedAt: iso(over.at ?? new Date()),
  thetas: Object.fromEntries(
    Object.entries(over.thetas ?? {}).map(([k, theta]) => [k, { theta, se: 0.3 }]),
  ),
  overallSeverity: (over.band ?? 'MILD') as 'MILD',
  riskFlag: false,
  riskEscalated: over.escalated ?? false,
  traumaExposed: false,
  priorities: [],
  qualityFlagged: false,
});

export const groupData = (
  groupId: string,
  over: Partial<{
    seed: Record<string, number>;
    status: 'active' | 'archived';
    minBand: 'MINIMAL' | 'MILD' | 'MODERATE' | 'SEVERE';
    maxBand: 'MINIMAL' | 'MILD' | 'MODERATE' | 'SEVERE';
    capacity: number;
    facilitatorId: string | null;
    facilitatorMissingSince: string | null;
  }> = {},
) => ({
  groupId,
  status: 'active' as const,
  seed: {},
  minBand: 'MINIMAL' as const,
  maxBand: 'MILD' as const,
  capacity: 12,
  facilitatorId: null,
  facilitatorMissingSince: null,
  ...over,
});

export const joinedData = (groupId: string, userId: string, completedAt = new Date()) => ({
  groupId,
  userId,
  joinedAt: iso(new Date()),
  assessmentId: newId('a'),
  assessmentCompletedAt: iso(completedAt),
});

export const leftData = (groupId: string, userId: string) => ({
  groupId,
  userId,
  leftAt: iso(new Date()),
  reason: 'left' as const,
});

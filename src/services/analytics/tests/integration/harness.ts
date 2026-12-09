import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { AckPolicy, DeliverPolicy, jetstream, jetstreamManager } from '@nats-io/jetstream';
import { connect } from '@nats-io/transport-node';
import {
  buildEnvelope,
  SERVICE_POLICY,
  type EventDef,
  type EventEnvelope,
} from '@serenite/contracts';
import {
  connectNats,
  createLogger,
  ensureKitSchema,
  startOutboxRelay,
} from '@serenite/service-kit';
import pg from 'pg';
import { createHmacPseudonymizer } from '../../src/infrastructure/hmac-pseudonymizer.js';
import { startConsumers } from '../../src/infrastructure/consumers.js';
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

export const FACT_TABLES = [
  'member',
  'consent',
  'assessment_fact',
  'membership_fact',
  'group_dim',
  'occurrence_dim',
  'attendance_fact',
  'rematch_fact',
  'diary_fact',
  'companion_risk_fact',
  'purged_user',
];

export const newKey = (): Buffer => randomBytes(32);

export async function startAnalytics(name: string) {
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
  const log = createLogger({ service: 'analytics', level: 'silent' });
  const pseudo = createHmacPseudonymizer(newKey());

  const nc = await connectNats({
    servers: env('NATS_URL'),
    user: 'analytics',
    pass: env('NATS_ANALYTICS_PASSWORD'),
    service: 'analytics',
  });
  const published: Array<[string, number]> = [];
  const js = jetstream(nc);
  const recording = {
    publish: async (...args: Parameters<typeof js.publish>) => {
      const ack = await js.publish(...args);
      published.push([ack.stream, ack.seq]);
      return ack;
    },
  } as typeof js;
  const relay = startOutboxRelay({ db, js: recording, log, pollMs: 100 });

  // The service's own consumers are permission-pinned, so the test reads and publishes as admin.
  const admin = await connect({
    servers: env('NATS_URL'),
    user: 'admin',
    pass: env('NATS_ADMIN_PASSWORD'),
  });
  const jsm = await jetstreamManager(admin);
  const reader = await jsm.consumers.add('ANALYTICS', {
    ack_policy: AckPolicy.None,
    filter_subject: 'analytics.>',
    deliver_policy: DeliverPolicy.New,
    inactive_threshold: 120_000_000_000,
  });
  const consumer = await jetstream(admin).consumers.get('ANALYTICS', reader.name);
  const seen: Array<EventEnvelope<Record<string, unknown>>> = [];
  const events = async (): Promise<typeof seen> => {
    const batch = await consumer.fetch({ max_messages: 100, expires: 1000 });
    for await (const m of batch) seen.push(m.json());
    return seen;
  };

  const adminJs = jetstream(admin);
  const durables: Record<string, string> = {};
  for (const { stream, filter, durable } of SERVICE_POLICY.analytics.consume) {
    durables[filter] = `${dbName}_${durable}`;
    await jsm.consumers.add(stream, {
      durable_name: durables[filter],
      ack_policy: AckPolicy.Explicit,
      filter_subject: filter,
      deliver_policy: DeliverPolicy.New,
      max_deliver: 5,
      backoff: [1, 1, 1, 1].map((s) => s * 1_000_000_000),
    });
  }
  const consumers = await startConsumers({ js: adminJs, db, pseudo, log, durables });
  const sent: Array<[string, number]> = [];
  async function send<T>(
    def: EventDef<T>,
    args: { subject: string; aggregateVersion: number; data: T },
  ): Promise<void> {
    const envelope = buildEnvelope(def, args);
    const ack = await adminJs.publish(def.type, JSON.stringify(envelope), { msgID: envelope.id });
    sent.push([ack.stream, ack.seq]);
  }

  const rows = <T>(sql: string, ...args: unknown[]): Promise<T[]> =>
    db.$queryRawUnsafe<T[]>(sql, ...args);
  const count = async (table: string, where = 'true', ...args: unknown[]): Promise<number> =>
    Number(
      (await rows<{ n: bigint }>(`select count(*) n from ${table} where ${where}`, ...args))[0]!.n,
    );
  const reset = async (): Promise<void> => {
    await db.$executeRawUnsafe(`truncate ${[...FACT_TABLES, 'daily_metric'].join(', ')}`);
  };
  const readerClient = async (): Promise<pg.Client> => {
    const pass = env('PG_ANALYTICS_READER_PASSWORD');
    await asSuperuser(
      'postgres',
      `do $$ begin if not exists (select 1 from pg_roles where rolname = 'analytics_reader')
         then create role analytics_reader login; end if; end $$`,
      `alter role analytics_reader password '${pass}'`,
    );
    const client = new pg.Client({
      connectionString: `postgres://analytics_reader:${pass}@${env('PG_HOST')}:5432/${dbName}`,
    });
    await client.connect();
    return client;
  };

  async function stop(): Promise<void> {
    await consumers.stop();
    await relay.stop();
    await nc.drain();
    await db.$disconnect();
    await jsm.consumers.delete('ANALYTICS', reader.name).catch(() => false);
    for (const { stream, filter } of SERVICE_POLICY.analytics.consume) {
      await jsm.consumers.delete(stream, durables[filter]!).catch(() => false);
    }
    for (const [stream, seq] of [...sent, ...published]) {
      await jsm.streams.deleteMessage(stream, seq).catch(() => false);
    }
    await admin.close();
    await asSuperuser('postgres', `drop database if exists ${dbName} with (force)`);
  }

  return { db, pseudo, events, rows, count, send, reset, readerClient, stop };
}

export type Harness = Awaited<ReturnType<typeof startAnalytics>>;

import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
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
import { buildEnvelope, SERVICE_POLICY, type EventDef } from '@serenite/contracts';
import { ensureKitSchema } from '@serenite/service-kit';
import pg from 'pg';
import pino from 'pino';
import { startConsumers, type ConsumerRow } from '../../src/infrastructure/consumers.js';
import { createPrisma } from '../../src/infrastructure/prisma.js';
import { projectionHandlers } from '../../src/infrastructure/projection-handlers.js';

process.loadEnvFile(
  fileURLToPath(new URL('../../../../../infra/compose/.env.dev', import.meta.url)),
);
const worktreeTag = createHash('sha1')
  .update(fileURLToPath(import.meta.url))
  .digest('hex')
  .slice(0, 6);
export const env = (key: string): string => process.env[key] ?? '';
const server = `postgres://postgres:${env('POSTGRES_PASSWORD')}@${env('PG_HOST')}:5432`;

export async function asSuperuser(...sql: string[]): Promise<void> {
  const client = new pg.Client({ connectionString: `${server}/postgres` });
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

export type Harness = Awaited<ReturnType<typeof startNotify>>;

export async function startNotify(
  name: string,
  { rows = projectionHandlers() }: { rows?: ConsumerRow[] } = {},
) {
  const dbName = `${name}_${worktreeTag}`;
  await asSuperuser(`drop database if exists ${dbName} with (force)`, `create database ${dbName}`);
  const url = `${server}/${dbName}`;
  execFileSync(
    process.execPath,
    [fileURLToPath(import.meta.resolve('prisma/build/index.js')), 'migrate', 'deploy'],
    {
      cwd: fileURLToPath(new URL('../..', import.meta.url)),
      env: { ...process.env, DATABASE_URL: url },
      stdio: 'pipe',
    },
  );
  const db = createPrisma(url);
  await ensureKitSchema(db);

  // The service's own durables are permission-pinned, so tests consume through admin.
  const nc = await connect({
    servers: env('NATS_URL'),
    user: 'admin',
    pass: env('NATS_ADMIN_PASSWORD'),
  });
  const js: JetStreamClient = jetstream(nc);
  const jsm = await jetstreamManager(nc);
  const durable = (policyDurable: string): string => `${dbName}_${policyDurable}`;
  const made: Array<[string, string]> = [];
  for (const row of rows) {
    const c = SERVICE_POLICY.notify.consume.find((p) => p.durable === row.policyDurable)!;
    await jsm.consumers.delete(c.stream, durable(c.durable)).catch(() => false);
    await jsm.consumers.add(c.stream, {
      durable_name: durable(c.durable),
      ack_policy: AckPolicy.Explicit,
      filter_subject: c.filter,
      deliver_policy: DeliverPolicy.New,
    });
    made.push([c.stream, durable(c.durable)]);
  }
  const consumers = await startConsumers({ js, db, log: pino({ level: 'silent' }), durable }, rows);

  const published: Array<[string, number]> = [];
  const publish = async <T>(
    def: EventDef<T>,
    subject: string,
    aggregateVersion: number,
    data: T,
  ) => {
    const envelope = buildEnvelope(def, { subject, aggregateVersion, data });
    const ack = await js.publish(def.type, JSON.stringify(envelope), { msgID: randomUUID() });
    published.push([ack.stream, ack.seq]);
    return envelope;
  };
  const count = async (sql: string, ...params: unknown[]): Promise<number> => {
    const [row] = await db.$queryRawUnsafe<Array<{ n: bigint }>>(sql, ...params);
    return Number(row?.n ?? 0);
  };
  const processed = async (id: string): Promise<boolean> =>
    (await count('select count(*) as n from kit.processed_event where event_id = $1::uuid', id)) >
    0;

  return {
    db,
    nc,
    js,
    jsm,
    publish,
    count,
    processed,
    async stop() {
      await consumers.stop();
      for (const [stream, d] of made) await jsm.consumers.delete(stream, d).catch(() => false);
      for (const [stream, seq] of published) {
        await jsm.streams.deleteMessage(stream, seq).catch(() => false);
      }
      await nc.close();
      await db.$disconnect();
      await asSuperuser(`drop database if exists ${dbName} with (force)`);
    },
  };
}

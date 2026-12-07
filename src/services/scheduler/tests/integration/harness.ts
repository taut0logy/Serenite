import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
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
  SERVICE_POLICY,
  type EventDef,
  type EventEnvelope,
} from '@serenite/contracts';
import {
  connectNats,
  createLogger,
  createService,
  ensureKitSchema,
  startOutboxRelay,
} from '@serenite/service-kit';
import pg from 'pg';
import { registerInternalRoutes } from '../../src/http/internal-routes.js';
import { startConsumers } from '../../src/infrastructure/consumers.js';
import { createPrisma } from '../../src/infrastructure/prisma.js';
import { createJobStore } from '../../src/infrastructure/prisma-job-store.js';
import { startRunner } from '../../src/infrastructure/runner.js';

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

export const DAILY_AT = '03:00';

export async function startScheduler(name: string) {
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
  const store = createJobStore(db);
  const log = createLogger({ service: 'scheduler', level: 'silent' });

  const nc = await connectNats({
    servers: env('NATS_URL'),
    user: 'scheduler',
    pass: env('NATS_SCHEDULER_PASSWORD'),
    service: 'scheduler',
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

  const app = await createService({
    name: 'scheduler',
    publicPort: 0,
    internalPort: 0,
    logger: log,
  });
  registerInternalRoutes(app.internal, { store, clock: () => new Date() });
  await app.start();
  const internal = `http://127.0.0.1:${(app.internal.server.address() as AddressInfo).port}`;

  // The service's own consumers are permission-pinned, so the test reads through admin.
  const admin = await connect({
    servers: env('NATS_URL'),
    user: 'admin',
    pass: env('NATS_ADMIN_PASSWORD'),
  });
  const jsm = await jetstreamManager(admin);
  const reader = await jsm.consumers.add('SCHEDULER', {
    ack_policy: AckPolicy.None,
    filter_subject: 'scheduler.>',
    deliver_policy: DeliverPolicy.New,
    inactive_threshold: 120_000_000_000,
  });
  const consumer = await jetstream(admin).consumers.get('SCHEDULER', reader.name);
  const seen: Array<EventEnvelope<Record<string, unknown>>> = [];
  const events = async (): Promise<typeof seen> => {
    const batch = await consumer.fetch({ max_messages: 100, expires: 1000 });
    for await (const m of batch) seen.push(m.json());
    return seen;
  };

  const adminJs = jetstream(admin);
  const durables: Record<string, string> = {};
  for (const { stream, filter, durable } of SERVICE_POLICY.scheduler.consume) {
    durables[filter] = `${dbName}_${durable}`;
    await jsm.consumers.add(stream, {
      durable_name: durables[filter],
      ack_policy: AckPolicy.Explicit,
      filter_subject: filter,
      deliver_policy: DeliverPolicy.New,
    });
  }
  const consumers = await startConsumers({ js: adminJs, db, store, log, durables });
  const sent: Array<[string, number]> = [];
  async function send<T>(
    def: EventDef<T>,
    args: { subject: string; aggregateVersion: number; data: T },
  ): Promise<EventEnvelope<T>> {
    const envelope = buildEnvelope(def, args);
    const ack = await adminJs.publish(def.type, JSON.stringify(envelope), {
      msgID: envelope.id,
    });
    sent.push([ack.stream, ack.seq]);
    return envelope;
  }
  async function resend<T>(def: EventDef<T>, envelope: EventEnvelope<T>): Promise<void> {
    const ack = await adminJs.publish(def.type, JSON.stringify(envelope), {
      msgID: `${envelope.id}-again`,
    });
    sent.push([ack.stream, ack.seq]);
  }

  const failures: string[] = [];
  const runners: Array<{ stop(): Promise<void> }> = [];
  const startRunners = (count: number): void => {
    for (let i = 0; i < count; i++) {
      runners.push(
        startRunner(
          {
            store: createJobStore(createPrisma(dbUrl)),
            at: DAILY_AT,
            log,
            signals: { fireFailed: (kind) => void failures.push(kind) },
          },
          100,
        ),
      );
    }
  };
  const stopRunners = async (): Promise<void> => {
    await Promise.all(runners.splice(0).map((r) => r.stop()));
  };

  const rows = <T>(sql: string, ...args: unknown[]): Promise<T[]> =>
    db.$queryRawUnsafe<T[]>(sql, ...args);
  const reset = async (): Promise<void> => {
    await stopRunners();
    failures.length = 0;
    await db.$executeRawUnsafe('truncate job, purged_user');
  };

  async function stop(): Promise<void> {
    await stopRunners();
    await consumers.stop();
    await relay.stop();
    await app.stop();
    await nc.drain();
    await db.$disconnect();
    await jsm.consumers.delete('SCHEDULER', reader.name).catch(() => false);
    for (const durable of Object.values(durables)) {
      const stream = SERVICE_POLICY.scheduler.consume.find(
        (c) => durables[c.filter] === durable,
      )!.stream;
      await jsm.consumers.delete(stream, durable).catch(() => false);
    }
    for (const [stream, seq] of [...sent, ...published]) {
      await jsm.streams.deleteMessage(stream, seq).catch(() => false);
    }
    await admin.close();
    await asSuperuser('postgres', `drop database if exists ${dbName} with (force)`);
  }

  return {
    db,
    store,
    internal,
    events,
    rows,
    send,
    resend,
    failures,
    startRunners,
    stopRunners,
    reset,
    stop,
  };
}

export type Harness = Awaited<ReturnType<typeof startScheduler>>;

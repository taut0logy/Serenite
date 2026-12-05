import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createServer, connect as tcp, type Server, type Socket } from 'node:net';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import {
  AckPolicy,
  DeliverPolicy,
  jetstream,
  jetstreamManager,
  type JetStreamClient,
  type JetStreamManager,
} from '@nats-io/jetstream';
import { connect, type NatsConnection } from '@nats-io/transport-node';
import { buildEnvelope, EmailRequested, type EventEnvelope } from '@serenite/contracts';
import pg from 'pg';
import { ensureKitSchema } from '@serenite/service-kit';
import pino from 'pino';
import { afterAll, beforeAll, expect, test } from 'vitest';
import type { EmailRequest } from '../../src/domain/email-request.js';
import { startAuthEmailConsumer } from '../../src/infrastructure/auth-email-consumer.js';
import { createPrisma, type Db } from '../../src/infrastructure/prisma.js';
import { SmtpMailSender } from '../../src/infrastructure/smtp-mail-sender.js';

process.loadEnvFile(
  fileURLToPath(new URL('../../../../../infra/compose/.env.dev', import.meta.url)),
);
const env = (key: string): string => process.env[key] ?? '';
const server = `postgres://postgres:${env('POSTGRES_PASSWORD')}@${env('PG_HOST')}:5432`;
const MAILPIT = 'http://127.0.0.1:8025/api/v1';
const durable = `notify-test-${randomUUID()}`;
const seqs: number[] = [];
const recipients: string[] = [];
let db: Db;
let nc: NatsConnection;
let js: JetStreamClient;
let jsm: JetStreamManager;
let consumer: { stop(): Promise<void> };
let smtp: Awaited<ReturnType<typeof smtpProxy>>;

// A real TCP hop in front of Mailpit, so SMTP can go down without touching the container.
async function smtpProxy() {
  const open = new Set<Socket>();
  let srv: Server | undefined;
  let port = 0;
  const up = () =>
    new Promise<void>((resolve) => {
      srv = createServer((client) => {
        const upstream = tcp(1025, '127.0.0.1');
        for (const s of [client, upstream]) {
          open.add(s);
          s.on('error', () => (client.destroy(), upstream.destroy()));
          s.on('close', () => open.delete(s));
        }
        client.pipe(upstream).pipe(client);
      });
      srv.listen(port, '127.0.0.1', () => {
        port = (srv?.address() as { port: number }).port;
        resolve();
      });
    });
  const down = () =>
    new Promise<void>((resolve) => {
      for (const s of open) s.destroy();
      if (srv?.listening) srv.close(() => resolve());
      else resolve();
    });
  await up();
  return { url: `smtp://127.0.0.1:${port}`, up, down };
}

const mailpitCount = async (to: string): Promise<number> => {
  const res = await fetch(`${MAILPIT}/search?query=${encodeURIComponent(`to:"${to}"`)}`);
  return ((await res.json()) as { messages_count: number }).messages_count;
};

const deliveries = async (eventId: string) =>
  db.emailDelivery.findMany({ where: { eventId }, select: { status: true } });

const consumerInfo = () => jsm.consumers.info('AUTH_EMAIL', durable);

async function waitFor(cond: () => boolean | Promise<boolean>): Promise<void> {
  for (let i = 0; i < 200; i++) {
    if (await cond()) return;
    await sleep(100);
  }
  throw new Error('timeout');
}

function verifyFor(): EventEnvelope<EmailRequest> {
  const to = `${randomUUID()}@example.com`;
  recipients.push(to);
  return buildEnvelope(EmailRequested, {
    subject: 'user-1',
    aggregateVersion: 1,
    data: { template: 'verify-email', to, name: 'Ana', url: 'https://serenite.test/verify' },
  });
}

const publish = async (e: EventEnvelope<EmailRequest>, msgID: string): Promise<void> => {
  seqs.push((await js.publish(EmailRequested.type, JSON.stringify(e), { msgID })).seq);
};

async function asSuperuser(...sql: string[]): Promise<void> {
  const client = new pg.Client({ connectionString: `${server}/postgres` });
  await client.connect();
  for (const q of sql) await client.query(q);
  await client.end();
}

beforeAll(async () => {
  await asSuperuser(
    'drop database if exists notify_test with (force)',
    'create database notify_test',
  );
  const url = `${server}/notify_test`;
  execFileSync(
    process.execPath,
    [fileURLToPath(import.meta.resolve('prisma/build/index.js')), 'migrate', 'deploy'],
    {
      cwd: fileURLToPath(new URL('../..', import.meta.url)),
      env: { ...process.env, DATABASE_URL: url },
      stdio: 'pipe',
    },
  );
  db = createPrisma(url);
  await ensureKitSchema(db);

  nc = await connect({ servers: env('NATS_URL'), user: 'admin', pass: env('NATS_ADMIN_PASSWORD') });
  js = jetstream(nc);
  jsm = await jetstreamManager(nc);
  // Own durable on the shared stream; only messages published after it exists.
  await jsm.consumers.add('AUTH_EMAIL', {
    durable_name: durable,
    filter_subject: EmailRequested.type,
    ack_policy: AckPolicy.Explicit,
    deliver_policy: DeliverPolicy.New,
    max_deliver: 5,
    backoff: [200, 1000, 2000, 5000].map((ms) => ms * 1_000_000),
  });

  smtp = await smtpProxy();
  const mail = new SmtpMailSender(smtp.url, 'Serenite <no-reply@serenite.test>');
  consumer = await startAuthEmailConsumer({
    js,
    db,
    durable,
    mail,
    log: pino({ level: 'silent' }),
  });
}, 60_000);

afterAll(async () => {
  await consumer?.stop();
  await jsm.consumers.delete('AUTH_EMAIL', durable).catch(() => false);
  for (const seq of seqs) await jsm.streams.deleteMessage('AUTH_EMAIL', seq).catch(() => false);
  await jsm.streams.purge('DLQ', { filter: `dlq.${durable}` }).catch(() => false);
  for (const to of recipients) {
    await fetch(`${MAILPIT}/search?query=${encodeURIComponent(`to:"${to}"`)}`, {
      method: 'DELETE',
    });
  }
  await smtp?.down();
  await nc?.close();
  await db?.$disconnect();
  await asSuperuser('drop database if exists notify_test with (force)');
});

test('one email per event even when redelivered', async () => {
  const e = verifyFor();
  await publish(e, e.id);
  await publish(e, `${e.id}-late`);
  await waitFor(async () => {
    const i = await consumerInfo();
    return i.num_pending + i.num_ack_pending === 0 && i.delivered.consumer_seq >= 2;
  });
  expect(await mailpitCount(e.data.to)).toBe(1);
  expect(await deliveries(e.id)).toEqual([{ status: 'sent' }]);
}, 30_000);

test('smtp down: delivered once after it returns', async () => {
  await smtp.down();
  const e = verifyFor();
  await publish(e, e.id);
  await waitFor(async () => (await consumerInfo()).num_redelivered >= 1);
  expect(await deliveries(e.id)).toEqual([]);
  await smtp.up();
  await waitFor(async () => (await mailpitCount(e.data.to)) === 1);
  await waitFor(async () => (await consumerInfo()).num_ack_pending === 0);
  expect(await mailpitCount(e.data.to)).toBe(1);
  expect(await deliveries(e.id)).toEqual([{ status: 'sent' }]);
}, 30_000);

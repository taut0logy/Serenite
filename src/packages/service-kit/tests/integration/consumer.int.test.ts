import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import {
  AckPolicy,
  jetstream,
  jetstreamManager,
  type JetStreamClient,
  type JetStreamManager,
} from '@nats-io/jetstream';
import type { NatsConnection } from '@nats-io/transport-node';
import { buildEnvelope, defineEvent } from '@serenite/contracts';
import pg from 'pg';
import pino from 'pino';
import { z } from 'zod';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { startConsumer } from '../../src/messaging/consumer.js';
import { ensureDlqStream } from '../../src/admin.js';
import { KIT_DDL, type SqlDb } from '../../src/messaging/sql.js';
import { connectAdmin } from '../helpers/nats.js';
import { pgAsSqlDb, testDatabaseUrl } from '../helpers/pg.js';

const Ping = defineEvent({
  service: 'test',
  aggregate: 'thing',
  name: 'pinged',
  version: 1,
  data: z.object({ n: z.number() }),
});

const log = pino({ level: 'silent' });
const pool = new pg.Pool({ connectionString: testDatabaseUrl() });
const db: SqlDb = pgAsSqlDb(pool);
let nc: NatsConnection;
let js: JetStreamClient;
let jsm: JetStreamManager;
// A fresh durable per test gives each one its own dlq subject and dedup ids,
// so the shared DLQ stream is never deleted, only purged of this test's subject.
let durable = '';
let base: {
  js: JetStreamClient;
  db: SqlDb;
  stream: string;
  durable: string;
  def: typeof Ping;
  log: typeof log;
};

const publish = (n: number) =>
  js.publish(
    Ping.type,
    JSON.stringify(buildEnvelope(Ping, { subject: 'thing-1', aggregateVersion: n, data: { n } })),
  );
const processedRows = async (): Promise<number> =>
  Number(
    (
      await pool.query<{ c: string }>(
        'select count(*) c from processed_event where consumer = $1',
        [durable],
      )
    ).rows[0]?.c,
  );
const dlqSubject = (): string => `dlq.${durable}`;
const dlqCount = async (): Promise<number> =>
  (await jsm.streams.info('DLQ', { subjects_filter: dlqSubject() })).state.subjects?.[
    dlqSubject()
  ] ?? 0;
const dlqHeader = async (name: string): Promise<string | undefined> =>
  (await jsm.streams.getMessage('DLQ', { last_by_subj: dlqSubject() }))?.header.get(name);
const pending = async (): Promise<number> => {
  const i = await jsm.consumers.info('TEST', durable);
  return i.num_pending + i.num_ack_pending;
};
async function waitFor(cond: () => boolean | Promise<boolean>): Promise<void> {
  for (let i = 0; i < 300; i++) {
    if (await cond()) return;
    await sleep(20);
  }
  throw new Error('timeout');
}

beforeAll(async () => {
  nc = await connectAdmin();
  js = jetstream(nc);
  jsm = await jetstreamManager(nc);
  await pool.query('drop table if exists outbox_event, processed_event, idempotency_key');
  await pool.query(KIT_DDL);
  await ensureDlqStream(jsm);
});

beforeEach(async () => {
  durable = `kit-test-${randomUUID()}`;
  await pool.query('truncate processed_event');
  await jsm.streams.delete('TEST').catch(() => false);
  await jsm.streams.add({ name: 'TEST', subjects: ['test.>'] });
  await jsm.consumers.add('TEST', {
    durable_name: durable,
    filter_subject: Ping.type,
    ack_policy: AckPolicy.Explicit,
    max_deliver: 5,
    backoff: [10, 10, 10, 10].map((ms) => ms * 1_000_000),
  });
  base = { js, db, stream: 'TEST', durable, def: Ping, log };
});

afterEach(async () => {
  await jsm.streams.purge('DLQ', { filter: dlqSubject() });
});

afterAll(async () => {
  await jsm.streams.delete('TEST').catch(() => false);
  await nc.close();
  await pool.end();
});

test('handler side effect happens once for duplicate deliveries, even past the dedup window', async () => {
  const env = buildEnvelope(Ping, { subject: 'thing-1', aggregateVersion: 1, data: { n: 1 } });
  await js.publish(Ping.type, JSON.stringify(env));
  await js.publish(Ping.type, JSON.stringify(env), { msgID: `${env.id}-late` });
  const seen: string[] = [];
  const c = await startConsumer({ ...base, handler: (e) => Promise.resolve(void seen.push(e.id)) });
  await waitFor(async () => (await pending()) === 0 && (await processedRows()) === 1);
  expect(seen).toEqual([env.id]);
  await c.stop();
});

test('handler rollback leaves no processed_event row and retries', async () => {
  let calls = 0;
  await publish(1);
  const c = await startConsumer({
    ...base,
    handler: () => {
      calls++;
      return calls === 1 ? Promise.reject(new Error('transient')) : Promise.resolve();
    },
  });
  await waitFor(() => calls === 2);
  await waitFor(async () => (await processedRows()) === 1);
  await c.stop();
});

test('a failed delivery is retried after its backoff, not at once', async () => {
  await jsm.consumers.update('TEST', durable, {
    backoff: [300, 300, 300, 300].map((ms) => ms * 1_000_000),
  });
  await publish(1);
  const at: number[] = [];
  const c = await startConsumer({
    ...base,
    handler: () => {
      at.push(Date.now());
      return at.length === 1 ? Promise.reject(new Error('transient')) : Promise.resolve();
    },
  });
  await waitFor(async () => (await processedRows()) === 1);
  expect((at[1] ?? 0) - (at[0] ?? 0)).toBeGreaterThanOrEqual(250);
  await c.stop();
});

test('persistent failure goes to the DLQ after 5 deliveries', async () => {
  await publish(1);
  let calls = 0;
  const c = await startConsumer({
    ...base,
    handler: () => {
      calls++;
      return Promise.reject(new Error('bug'));
    },
  });
  await waitFor(async () => (await dlqCount()) === 1);
  expect(calls).toBe(5);
  expect(await processedRows()).toBe(0);
  expect(await dlqHeader('Serenite-Dlq-Reason')).toBe('handler');
  await c.stop();
});

test('schema-invalid payload is dead-lettered without calling the handler', async () => {
  await js.publish(Ping.type, JSON.stringify({ specversion: '1.0', data: { n: 'x' } }));
  const handler = vi.fn();
  const c = await startConsumer({ ...base, handler });
  await waitFor(async () => (await dlqCount()) === 1);
  expect(handler).not.toHaveBeenCalled();
  expect(await dlqHeader('Serenite-Dlq-Reason')).toBe('schema');
  await c.stop();
});

test('envelope type that differs from the subject is dead-lettered as schema', async () => {
  const env = buildEnvelope(Ping, { subject: 'thing-1', aggregateVersion: 1, data: { n: 1 } });
  await js.publish(Ping.type, JSON.stringify({ ...env, type: 'test.thing.other.v1' }));
  const handler = vi.fn();
  const c = await startConsumer({ ...base, handler });
  await waitFor(async () => (await dlqCount()) === 1);
  expect(handler).not.toHaveBeenCalled();
  expect(await dlqHeader('Serenite-Dlq-Reason')).toBe('schema');
  await c.stop();
});

test('missing durable rejects at startup naming stream and durable', async () => {
  await expect(
    startConsumer({ ...base, durable: 'nope', handler: () => Promise.resolve() }),
  ).rejects.toThrow(/nope.*TEST/);
});

test('slow handler is kept alive and not redelivered', async () => {
  await jsm.consumers.delete('TEST', durable);
  await jsm.consumers.add('TEST', {
    durable_name: durable,
    filter_subject: Ping.type,
    ack_policy: AckPolicy.Explicit,
    max_deliver: 5,
    backoff: [200, 200, 200, 200].map((ms) => ms * 1_000_000),
  });
  await publish(1);
  let calls = 0;
  const c = await startConsumer({
    ...base,
    handler: async () => {
      calls++;
      await sleep(600);
    },
  });
  await waitFor(async () => (await processedRows()) === 1);
  await waitFor(async () => (await pending()) === 0);
  expect(calls).toBe(1);
  await c.stop();
});

test('dead letter survives a failing DLQ publish and is stored once', async () => {
  await js.publish(Ping.type, JSON.stringify({ bad: true }));
  let fails = 2;
  const flaky = new Proxy(js, {
    get: (t, k) =>
      k === 'publish'
        ? (subj: string, ...rest: unknown[]) =>
            fails-- > 0
              ? Promise.reject(new Error('down'))
              : (t.publish.bind(t) as (...a: unknown[]) => Promise<unknown>)(subj, ...rest)
        : (Reflect.get(t, k, t) as unknown),
  });
  const c = await startConsumer({ ...base, js: flaky, handler: () => Promise.resolve() });
  await waitFor(async () => (await dlqCount()) === 1);
  await waitFor(async () => (await pending()) === 0);
  expect(await dlqCount()).toBe(1);
  await c.stop();
});

import { setTimeout as sleep } from 'node:timers/promises';
import { jetstream, jetstreamManager, type JetStreamClient } from '@nats-io/jetstream';
import type { NatsConnection } from '@nats-io/transport-node';
import { defineEvent } from '@serenite/contracts';
import pg from 'pg';
import pino from 'pino';
import { z } from 'zod';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { enqueue, startOutboxRelay } from '../../src/messaging/outbox.js';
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

const Stray = defineEvent({
  service: 'nostream',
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

const args = (n: number) => ({ subject: 'thing-1', aggregateVersion: n, data: { n } });
const pendingRows = async (): Promise<number> =>
  Number(
    (
      await db.$queryRawUnsafe<{ c: string }[]>(
        'select count(*) c from kit.outbox_event where published_at is null',
      )
    )[0]?.c,
  );
const streamCount = async (name: string): Promise<number> =>
  (await (await jetstreamManager(nc)).streams.info(name)).state.messages;

async function runRelayOnce(): Promise<void> {
  const relay = startOutboxRelay({ db, js, log, pollMs: 10 });
  for (let i = 0; i < 200 && (await pendingRows()) > 0; i++) await sleep(10);
  await relay.stop();
}

beforeAll(async () => {
  nc = await connectAdmin();
  js = jetstream(nc);
  await pool.query('drop schema if exists kit cascade');
  await pool.query(KIT_DDL);
});

beforeEach(async () => {
  await pool.query('truncate kit.outbox_event, kit.processed_event');
  const jsm = await jetstreamManager(nc);
  await jsm.streams.delete('TEST').catch(() => false);
  await jsm.streams.add({ name: 'TEST', subjects: ['test.>'] });
});

afterAll(async () => {
  await (await jetstreamManager(nc)).streams.delete('TEST').catch(() => false);
  await nc.close();
  await pool.end();
});

test('rolled-back transaction publishes nothing', async () => {
  await expect(
    db.$transaction(async (tx) => {
      await enqueue(tx, Ping, args(1));
      throw new Error('rollback');
    }),
  ).rejects.toThrow();
  await runRelayOnce();
  expect(await streamCount('TEST')).toBe(0);
});

test('committed event is published once even if two relays race', async () => {
  await db.$transaction((tx) => enqueue(tx, Ping, args(1)));
  await Promise.all([runRelayOnce(), runRelayOnce()]);
  expect(await streamCount('TEST')).toBe(1);
  expect(await pendingRows()).toBe(0);
});

test('NATS unavailable: rows stay pending, relay survives, then publishes', async () => {
  await db.$transaction((tx) => enqueue(tx, Ping, args(2)));
  const broken = { publish: () => Promise.reject(new Error('down')) } as unknown as JetStreamClient;
  const relay = startOutboxRelay({ db, js: broken, log, pollMs: 50 });
  await sleep(200);
  expect(await pendingRows()).toBe(1);
  await relay.stop();
  await runRelayOnce();
  expect(await pendingRows()).toBe(0);
});

test('failing publish with a backlog does not spin', async () => {
  for (let i = 0; i < 3; i++) await db.$transaction((tx) => enqueue(tx, Ping, args(i)));
  let calls = 0;
  const broken = {
    publish: () => {
      calls++;
      return Promise.reject(new Error('down'));
    },
  } as unknown as JetStreamClient;
  const relay = startOutboxRelay({ db, js: broken, log, batchSize: 1, pollMs: 50 });
  await sleep(200);
  await relay.stop();
  expect(calls).toBeLessThanOrEqual(10);
});

test('a row that cannot be published holds up only its own subject', async () => {
  await db.$transaction((tx) => enqueue(tx, Stray, args(1)));
  await db.$transaction((tx) => enqueue(tx, Ping, { ...args(2), subject: 'thing-2' }));
  const relay = startOutboxRelay({ db, js, log, pollMs: 10 });
  for (let i = 0; i < 200 && (await streamCount('TEST')) === 0; i++) await sleep(10);
  await relay.stop();
  expect(await streamCount('TEST')).toBe(1);
  const [stray] = await db.$queryRawUnsafe<{ attempts: number }[]>(
    'select attempts from kit.outbox_event where published_at is null',
  );
  expect(stray?.attempts).toBeGreaterThan(0);
});

test('a slow publish marks each row as it goes instead of holding the batch', async () => {
  for (let i = 0; i < 3; i++) await db.$transaction((tx) => enqueue(tx, Ping, args(i)));
  const slow = {
    publish: async (...a: Parameters<JetStreamClient['publish']>) => {
      await sleep(300);
      return js.publish(...a);
    },
  } as JetStreamClient;
  const relay = startOutboxRelay({ db, js: slow, log, pollMs: 10 });
  await sleep(450);
  const midway = await pendingRows();
  await relay.stop();
  expect(midway).toBe(2);
  await runRelayOnce();
  expect(await streamCount('TEST')).toBe(3);
});

test('two relays keep same-subject order while a publish is slow', async () => {
  for (let i = 1; i <= 4; i++) await db.$transaction((tx) => enqueue(tx, Ping, args(i)));
  const seen: number[] = [];
  const slowFirst = (delay: number) =>
    ({
      publish: async (...a: Parameters<JetStreamClient['publish']>) => {
        const n = (
          JSON.parse(new TextDecoder().decode(a[1] as Uint8Array)) as { data: { n: number } }
        ).data.n;
        if (n === 1) await sleep(delay);
        seen.push(n);
        return js.publish(...a);
      },
    }) as JetStreamClient;
  const relays = [
    startOutboxRelay({ db, js: slowFirst(400), log, pollMs: 10 }),
    startOutboxRelay({ db, js: slowFirst(400), log, pollMs: 10 }),
  ];
  for (let i = 0; i < 200 && (await pendingRows()) > 0; i++) await sleep(20);
  await Promise.all(relays.map((r) => r.stop()));
  expect(seen).toEqual([1, 2, 3, 4]);
});

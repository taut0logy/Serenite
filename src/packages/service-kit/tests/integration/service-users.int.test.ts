import { setTimeout as sleep } from 'node:timers/promises';
import { jetstream, jetstreamManager, type JetStreamManager } from '@nats-io/jetstream';
import type { NatsConnection } from '@nats-io/transport-node';
import { defineEvent, type ServiceName } from '@serenite/contracts';
import pg from 'pg';
import pino from 'pino';
import { z } from 'zod';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { provisionMessaging } from '../../src/admin.js';
import { startConsumer } from '../../src/messaging/consumer.js';
import { connectNats } from '../../src/messaging/nats.js';
import { enqueue, startOutboxRelay } from '../../src/messaging/outbox.js';
import { KIT_DDL } from '../../src/messaging/sql.js';
import { connectAdmin } from '../helpers/nats.js';
import { pgAsSqlDb, testDatabaseUrl } from '../helpers/pg.js';

// Runs the real profile and matcher NATS users against the real matcher durable.
// That durable is shared with dev and CI, so only this test's messages are removed.
const Completed = defineEvent({
  service: 'profile',
  aggregate: 'assessment',
  name: 'completed',
  version: 1,
  data: z.object({ probe: z.string() }),
});
const DURABLE = 'matcher-assessments';

const log = pino({ level: 'silent' });
const pool = new pg.Pool({ connectionString: testDatabaseUrl() });
const db = pgAsSqlDb(pool);
let admin: NatsConnection;
let jsm: JetStreamManager;
let profile: NatsConnection;
let matcher: NatsConnection;
let profileSeq: number | undefined;
let dlqSeq: number | undefined;

const connectAs = (service: ServiceName): Promise<NatsConnection> =>
  connectNats({
    servers: process.env['NATS_URL'] ?? '',
    user: service,
    pass: process.env[`NATS_${service.toUpperCase()}_PASSWORD`] ?? '',
    service,
  });
const pending = async (): Promise<number> => {
  const i = await jsm.consumers.info('PROFILE', DURABLE);
  return i.num_pending + i.num_ack_pending;
};
const lastSeq = async (stream: string): Promise<number> =>
  (await jsm.streams.info(stream)).state.last_seq;
async function waitFor(cond: () => boolean | Promise<boolean>): Promise<void> {
  for (let i = 0; i < 500; i++) {
    if (await cond()) return;
    await sleep(20);
  }
  throw new Error('timeout');
}
// unset start means setup never recorded it, so there is nothing of ours to drop
async function dropSince(stream: string, after: number | undefined): Promise<void> {
  if (after === undefined) return;
  const last = await lastSeq(stream);
  for (let seq = after + 1; seq <= last; seq++) {
    await jsm.streams.deleteMessage(stream, seq).catch(() => false);
  }
}

beforeAll(async () => {
  admin = await connectAdmin();
  jsm = await jetstreamManager(admin);
  await provisionMessaging(jsm);
  // the durable is shared, so never eat someone else's events
  if ((await pending()) > 0) throw new Error(`${DURABLE} has pending messages; drain it first`);
  profileSeq = await lastSeq('PROFILE');
  dlqSeq = await lastSeq('DLQ');
  await pool.query('drop table if exists outbox_event, processed_event, idempotency_key');
  await pool.query(KIT_DDL);
  profile = await connectAs('profile');
  matcher = await connectAs('matcher');
});

afterAll(async () => {
  await dropSince('PROFILE', profileSeq);
  await dropSince('DLQ', dlqSeq);
  await Promise.all([profile, matcher, admin].map((nc) => nc?.close()));
  await pool.end();
});

test('service users relay, consume, retry and dead-letter on the real durable', async () => {
  let calls = 0;
  const consumer = await startConsumer({
    js: jetstream(matcher),
    db,
    stream: 'PROFILE',
    durable: DURABLE,
    def: Completed,
    log,
    handler: () => (++calls === 1 ? Promise.reject(new Error('transient')) : Promise.resolve()),
  });
  expect(await consumer.ready()).toBe(true);

  // relay publishes as profile; matcher fails once, gets a redelivery, then acks
  await db.$transaction((tx) =>
    enqueue(tx, Completed, { subject: 'a-1', aggregateVersion: 1, data: { probe: 'x' } }),
  );
  const relay = startOutboxRelay({ db, js: jetstream(profile), log, pollMs: 20 });
  await waitFor(() => calls === 2);
  await waitFor(async () => (await pending()) === 0);
  await relay.stop();

  // a schema failure is dead-lettered by matcher and terminated
  await jetstream(profile).publish(Completed.type, JSON.stringify({ bad: true }));
  await waitFor(async () => (await lastSeq('DLQ')) > (dlqSeq ?? 0));
  await waitFor(async () => (await pending()) === 0);
  const dead = await jsm.streams.getMessage('DLQ', { last_by_subj: `dlq.${DURABLE}` });
  expect(dead?.header.get('Serenite-Dlq-Reason')).toBe('schema');
  expect(calls).toBe(2);
  await consumer.stop();
});

import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { AckPolicy, DeliverPolicy, jetstream, jetstreamManager } from '@nats-io/jetstream';
import { connect, headers } from '@nats-io/transport-node';
import { buildEnvelope, UserCreated } from '@serenite/contracts';
import {
  connectNats,
  createLogger,
  createService,
  createUserTokenVerifier,
  startConsumer,
  startOutboxRelay,
  userAuth,
} from '@serenite/service-kit';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type CryptoKey } from 'jose';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { registerHttp } from '../../src/http/app.js';
import { createDlqReader } from '../../src/infrastructure/dlq-reader.js';
import { createAuditor } from '../../src/infrastructure/prisma-auditor.js';
import { createOverviewReader } from '../../src/infrastructure/prisma-overview-reader.js';
import { startAnalytics, waitFor, type Harness } from './harness.js';

const env = (key: string): string => process.env[key] ?? '';
let h: Harness;
let base: string;
let signKey: CryptoKey;
let stop: () => Promise<void>;
let admin: Awaited<ReturnType<typeof connect>>;
const dlqSeqs: number[] = [];

const token = (roles: string[], amr: string[], age = 0) =>
  new SignJWT({ sid: 's1', roles, auth_time: Math.floor(Date.now() / 1000) - age, amr })
    .setProtectedHeader({ alg: 'EdDSA', kid: 'k1' })
    .setSubject('adm')
    .setIssuer('auth')
    .setAudience('serenite-api')
    .setIssuedAt()
    .setExpirationTime('10m')
    .sign(signKey);

const call = async (
  method: string,
  path: string,
  { body, roles = ['admin'], amr = ['pwd', 'otp'], age = 0 } = {} as {
    body?: unknown;
    roles?: string[];
    amr?: string[];
    age?: number;
  },
) =>
  fetch(`${base}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${await token(roles, amr, age)}`,
      ...(body !== undefined && { 'content-type': 'application/json' }),
      ...(method !== 'GET' && { 'idempotency-key': randomUUID() }),
    },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });

const F = '/v1/analytics/admin/failed-events';

beforeAll(async () => {
  h = await startAnalytics('analytics_admin');
  const pair = await generateKeyPair('EdDSA');
  signKey = pair.privateKey;
  const keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(pair.publicKey)), kid: 'k1' }] });
  const nc = await connectNats({
    servers: env('NATS_URL'),
    user: 'analytics',
    pass: env('NATS_ANALYTICS_PASSWORD'),
    service: 'analytics',
  });
  admin = await connect({
    servers: env('NATS_URL'),
    user: 'admin',
    pass: env('NATS_ADMIN_PASSWORD'),
  });
  const relay = startOutboxRelay({
    db: h.db,
    js: jetstream(nc),
    log: createLogger({ service: 'analytics', level: 'silent' }),
    pollMs: 100,
  });
  const app = await createService({
    name: 'analytics',
    publicPort: 0,
    internalPort: 0,
    logger: createLogger({ service: 'analytics', level: 'silent' }),
  });
  userAuth(app.public, createUserTokenVerifier({ keys }));
  registerHttp(app.public, {
    dlq: await createDlqReader(nc),
    audit: createAuditor(h.db),
    overview: createOverviewReader(h.db),
  });
  await app.start();
  base = `http://127.0.0.1:${(app.public.server.address() as AddressInfo).port}`;
  stop = async () => {
    const jsm = await jetstreamManager(admin);
    for (const seq of dlqSeqs) await jsm.streams.deleteMessage('DLQ', seq).catch(() => false);
    await app.stop();
    await relay.stop();
    await nc.drain();
    await admin.close();
    await h.stop();
  };
}, 60_000);
afterAll(() => stop());

test('only admins with 2FA get in, and a stale session cannot retry', async () => {
  expect((await call('GET', F, { roles: ['responder'] })).status).toBe(403);
  const noOtp = await call('GET', F, { amr: ['pwd'] });
  expect(((await noOtp.json()) as { code: string }).code).toBe('auth.two_factor_required');
  const stale = await call('POST', `${F}/1/retry`, { body: { reason: 'x' }, age: 3600 });
  expect(stale.status).toBe(403);
  expect(((await stale.json()) as { code: string }).code).toBe('auth.reauth_required');
});

test('overview nulls every count under five and keeps the rest', async () => {
  await h.db.$executeRawUnsafe(`truncate daily_metric`);
  await h.db.$executeRawUnsafe(
    `insert into daily_metric (day, metric, dim, value) values
      (current_date, 'signups', '', 7), (current_date, 'assessments', 'first', 4),
      (current_date, 'companion_risk', '1', 5), (current_date, 'companion_risk', '2', 2)`,
  );
  const res = await call('GET', '/v1/analytics/admin/overview?weeks=2');
  const { weeks } = (await res.json()) as { weeks: Array<Record<string, unknown>> };
  expect(weeks).toHaveLength(2);
  expect(weeks.at(-1)).toMatchObject({
    signUps: 7,
    assessments: null,
    activeGroups: null,
    attendance: null,
    diaryWriters: null,
    companionRisk: { concerned: 5, urgent: null, emergency: null },
  });
  expect(weeks[0]).toMatchObject({ signUps: null });
});

const dlqCopy = async (durable: string, subject: string, body: object): Promise<number> => {
  const h2 = headers();
  h2.set('Serenite-Dlq-Reason', 'handler');
  h2.set('Serenite-Dlq-Subject', subject);
  h2.set('Serenite-Dlq-Attempts', '5');
  const ack = await jetstream(admin).publish(`dlq.${durable}`, JSON.stringify(body), {
    headers: h2,
  });
  dlqSeqs.push(ack.seq);
  return ack.seq;
};

test('a failed event shows keys only, and discard removes it with an audit entry', async () => {
  const seq = await dlqCopy('analytics-probe-x', 'auth.user.created.v1', {
    id: randomUUID(),
    subject: 'user-1',
    data: { secretText: 'do not leak' },
  });
  const res = await call('GET', `${F}?cursor=${seq - 1}`);
  const text = await res.text();
  expect(text).not.toContain('do not leak');
  expect(text).not.toContain('secretText');
  const item = (JSON.parse(text) as { items: Array<Record<string, unknown>> }).items.find(
    (i) => i['seq'] === seq,
  );
  expect(item).toMatchObject({
    service: 'analytics',
    consumer: 'analytics-probe-x',
    type: 'auth.user.created.v1',
    subjectId: 'user-1',
    error: 'handler',
    attempts: 5,
    keys: ['id', 'subject', 'data'],
  });
  const gone = await call('POST', `${F}/${seq}/discard`, { body: { reason: 'poison' } });
  expect(gone.status).toBe(204);
  const left = (await (await call('GET', `${F}?cursor=${seq - 1}`)).json()) as {
    items: Array<{ seq: number }>;
  };
  expect(left.items.some((x) => x.seq === seq)).toBe(false);
  const [row] = await h.rows<{ a: string; r: string }>(
    `select envelope->'data'->>'action' a, envelope->'data'->>'reason' r from kit.outbox_event
     where type = 'analytics.admin.action.v1'`,
  );
  expect(row).toEqual({ a: 'dlq.discarded', r: 'poison' });
});

test('retrying the same failed event twice has one consumer effect', async () => {
  const jsm = await jetstreamManager(admin);
  const js = jetstream(admin);
  const durable = `analytics_admin_probe_${randomUUID().slice(0, 6)}`;
  await jsm.consumers.add('AUTH', {
    durable_name: durable,
    ack_policy: AckPolicy.Explicit,
    filter_subject: UserCreated.type,
    deliver_policy: DeliverPolicy.New,
  });
  let effects = 0;
  const probe = await startConsumer({
    js,
    db: h.db,
    stream: 'AUTH',
    durable,
    def: UserCreated,
    handler: () => {
      effects += 1;
      return Promise.resolve();
    },
    log: createLogger({ service: 'analytics', level: 'silent' }),
  });
  try {
    const envelope = buildEnvelope(UserCreated, {
      subject: randomUUID(),
      aggregateVersion: 1,
      data: { userId: randomUUID(), createdAt: new Date().toISOString() },
    });
    const ack = await js.publish(UserCreated.type, JSON.stringify(envelope));
    await waitFor(() => Promise.resolve(effects === 1));
    const [a, b] = [
      await dlqCopy(durable, UserCreated.type, envelope),
      await dlqCopy(durable, UserCreated.type, envelope),
    ];
    const first = await call('POST', `${F}/${a}/retry`, { body: { reason: 'fixed' } });
    expect(first.status).toBe(204);
    await waitFor(
      async () => (await jsm.consumers.info('AUTH', durable)).ack_floor.stream_seq > ack.seq,
    );
    const second = await call('POST', `${F}/${b}/retry`, { body: { reason: 'again' } });
    expect(second.status).toBe(409);
    expect(effects).toBe(1);
    expect(
      (
        await h.rows<{ n: bigint }>(
          `select count(*) n from kit.processed_event where consumer = $1`,
          durable,
        )
      )[0]!.n,
    ).toBe(1n);
    await jsm.streams.deleteMessage('AUTH', ack.seq).catch(() => false);
  } finally {
    await probe.stop();
    await jsm.consumers.delete('AUTH', durable).catch(() => false);
  }
});

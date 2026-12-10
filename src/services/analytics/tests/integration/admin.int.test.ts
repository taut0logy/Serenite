import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { AckPolicy, DeliverPolicy, jetstream, jetstreamManager } from '@nats-io/jetstream';
import { connect, headers } from '@nats-io/transport-node';
import { buildEnvelope, ResearchConsentChanged } from '@serenite/contracts';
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
    sql: h.db,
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

test('overview shows completed weeks only and hides a whole risk family when any level is small', async () => {
  await h.db.$executeRawUnsafe(`truncate daily_metric`);
  const day = (back: number) => `(date_trunc('week', now())::date - ${back})`;
  await h.db.$executeRawUnsafe(
    `insert into daily_metric (day, metric, dim, value) values
      (${day(3)}, 'signups', '', 7), (${day(3)}, 'assessments', 'first', 4),
      (${day(3)}, 'companion_risk', '1', 6), (${day(3)}, 'companion_risk', '2', 2),
      (${day(3)}, 'companion_risk', '3', 1),
      (${day(10)}, 'companion_risk', '1', 5), (${day(10)}, 'companion_risk', '2', 6),
      (${day(10)}, 'companion_risk', '3', 5),
      (current_date, 'signups', '', 9)`,
  );
  const res = await call('GET', '/v1/analytics/admin/overview?weeks=2');
  const { weeks } = (await res.json()) as { weeks: Array<Record<string, unknown>> };
  expect(weeks).toHaveLength(2);
  expect(weeks[1]).toMatchObject({
    signUps: 7,
    assessments: null,
    activeGroups: null,
    attendance: null,
    diaryWriters: null,
    companionRisk: { concerned: null, urgent: null, emergency: null },
  });
  expect(weeks[0]).toMatchObject({ companionRisk: { concerned: 5, urgent: 6, emergency: 5 } });
});

test('request errors: missing key, unknown seq, retired subject, body without id', async () => {
  const noKey = await fetch(`${base}${F}/1/discard`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${await token(['admin'], ['pwd', 'otp'])}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ reason: 'x' }),
  });
  expect(noKey.status).toBe(400);
  const missing = await call('POST', `${F}/2000000000/discard`, { body: { reason: 'x' } });
  expect(missing.status).toBe(404);
  const roleSeq = await dlqCopy('analytics-probe-y', 'auth.user.roles.changed.v1', { id: 'x' });
  const blocked = await call('POST', `${F}/${roleSeq}/retry`, { body: { reason: 'x' } });
  expect(blocked.status).toBe(409);
  expect(((await blocked.json()) as { code: string }).code).toBe('analytics.dlq_not_retryable');
  for (const subject of ['groups.admin.action.v1', 'groups.membership.joined.v1']) {
    const seq = await dlqCopy('analytics-probe-y', subject, { id: randomUUID() });
    const r = await call('POST', `${F}/${seq}/retry`, { body: { reason: 'x' } });
    expect(r.status).toBe(409);
  }
  const list = (await (await call('GET', `${F}?cursor=${roleSeq - 1}`)).json()) as unknown;
  expect(list).toHaveProperty('nextCursor');
  expect((list as { items: Array<{ seq: number; retryable: boolean }> }).items[0]).toMatchObject({
    seq: roleSeq,
    retryable: false,
  });
  const noId = await dlqCopy('analytics-probe-y', ResearchConsentChanged.type, { data: {} });
  const bad = await call('POST', `${F}/${noId}/retry`, { body: { reason: 'x' } });
  expect(bad.status).toBe(422);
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

test('a replayed discard with the same key returns the first answer and audits once', async () => {
  const seq = await dlqCopy('analytics-probe-z', 'auth.user.created.v1', { id: randomUUID() });
  const send = async () =>
    fetch(`${base}${F}/${seq}/discard`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${await token(['admin'], ['pwd', 'otp'])}`,
        'content-type': 'application/json',
        'idempotency-key': 'replay-discard-1',
      },
      body: JSON.stringify({ reason: 'poison' }),
    });
  expect((await send()).status).toBe(204);
  expect((await send()).status).toBe(204);
  const [row] = await h.rows<{ n: bigint }>(
    `select count(*) n from kit.outbox_event where envelope->'data'->>'targetId' = $1`,
    String(seq),
  );
  expect(Number(row!.n)).toBe(1);
});

test('retrying the same failed event twice has one consumer effect', async () => {
  const jsm = await jetstreamManager(admin);
  const js = jetstream(admin);
  const durable = `analytics_admin_probe_${randomUUID().slice(0, 6)}`;
  await jsm.consumers.add('PROFILE', {
    durable_name: durable,
    ack_policy: AckPolicy.Explicit,
    filter_subject: ResearchConsentChanged.type,
    deliver_policy: DeliverPolicy.New,
  });
  let effects = 0;
  const probe = await startConsumer({
    js,
    db: h.db,
    stream: 'PROFILE',
    durable,
    def: ResearchConsentChanged,
    handler: () => {
      effects += 1;
      return Promise.resolve();
    },
    log: createLogger({ service: 'analytics', level: 'silent' }),
  });
  try {
    const envelope = buildEnvelope(ResearchConsentChanged, {
      subject: randomUUID(),
      aggregateVersion: 1,
      data: { userId: randomUUID(), consented: true, changedAt: new Date().toISOString() },
    });
    const ack = await js.publish(ResearchConsentChanged.type, JSON.stringify(envelope));
    await waitFor(() => Promise.resolve(effects === 1));
    const [a, b] = [
      await dlqCopy(durable, ResearchConsentChanged.type, envelope),
      await dlqCopy(durable, ResearchConsentChanged.type, envelope),
    ];
    const first = await call('POST', `${F}/${a}/retry`, { body: { reason: 'fixed' } });
    expect(first.status).toBe(204);
    await waitFor(
      async () => (await jsm.consumers.info('PROFILE', durable)).ack_floor.stream_seq > ack.seq,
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
    await jsm.streams.deleteMessage('PROFILE', ack.seq).catch(() => false);
  } finally {
    await probe.stop();
    await jsm.consumers.delete('PROFILE', durable).catch(() => false);
  }
});

import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { MembershipJoined, MembershipLeft, UserRestored, UserSuspended } from '@serenite/contracts';
import {
  createLogger,
  createService,
  createUserTokenVerifier,
  userAuth,
} from '@serenite/service-kit';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type CryptoKey } from 'jose';
import pino from 'pino';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { CHUNK, sendDue } from '../../src/application/announcements.js';
import { registerHttp } from '../../src/http/app.js';
import { createAnnouncementStore } from '../../src/infrastructure/prisma-announcement-store.js';
import { createCrisisStore } from '../../src/infrastructure/prisma-crisis-store.js';
import { createDeviceStore } from '../../src/infrastructure/prisma-device-store.js';
import { createInboxReader } from '../../src/infrastructure/prisma-inbox-reader.js';
import { createPreferenceStore } from '../../src/infrastructure/prisma-preference-store.js';
import { createResponderReader } from '../../src/infrastructure/prisma-responder-reader.js';
import { notifyHandlers } from '../../src/infrastructure/trigger-handlers.js';
import { startNotify, waitFor, type Harness } from './harness.js';

let h: Harness;
let stop: () => Promise<void>;
let base: string;
let signKey: CryptoKey;

const token = (userId: string, age = 0) =>
  new SignJWT({
    sid: `s-${userId}`,
    roles: ['admin'],
    auth_time: Math.floor(Date.now() / 1000) - age,
    amr: ['pwd', 'otp'],
  })
    .setProtectedHeader({ alg: 'EdDSA', kid: 'k1' })
    .setSubject(userId)
    .setIssuer('auth')
    .setAudience('serenite-api')
    .setIssuedAt()
    .setExpirationTime('10m')
    .sign(signKey);

const call = async (method: string, path: string, body?: unknown, age = 0) =>
  fetch(`${base}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${await token('adm', age)}`,
      ...(body !== undefined && { 'content-type': 'application/json' }),
      ...(method !== 'GET' && { 'idempotency-key': randomUUID() }),
    },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });

const A = '/v1/notifications/admin/announcements';
const text = { en: 'Maintenance tonight', bn: 'আজ রাতে রক্ষণাবেক্ষণ' };
const draft = (over: object = {}) => ({
  title: text,
  body: text,
  audience: 'responders',
  channels: ['in_app', 'email'],
  service: false,
  reason: 'planned work',
  ...over,
});
const person = async (roles: string[] = []) => {
  const userId = randomUUID();
  await h.db.recipient.create({ data: { userId, roles, name: userId, email: `${userId}@x.test` } });
  return userId;
};
const mine = (userId: string) =>
  h.db.notification.findMany({ where: { userId, kind: 'announcement' }, include: { tasks: true } });
const auditActions = async (id: string) =>
  (
    await h.db.$queryRawUnsafe<Array<{ a: string }>>(
      `select envelope->'data'->>'action' as a from kit.outbox_event where subject = $1`,
      id,
    )
  )
    .map((r) => r.a)
    .sort();

beforeAll(async () => {
  h = await startNotify('notify_announce', {
    rows: notifyHandlers({
      log: pino({ level: 'silent' }),
      signals: { delivery: () => undefined, escalationUnreached: () => undefined },
    }),
  });
  const pair = await generateKeyPair('EdDSA');
  signKey = pair.privateKey;
  const keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(pair.publicKey)), kid: 'k1' }] });
  const app = await createService({
    name: 'notify',
    publicPort: 0,
    internalPort: 0,
    logger: createLogger({ service: 'notify', level: 'silent' }),
  });
  userAuth(app.public, createUserTokenVerifier({ keys }));
  registerHttp(app.public, {
    sql: h.db,
    inbox: createInboxReader(h.db),
    preferences: createPreferenceStore(h.db),
    devices: createDeviceStore(h.db),
    allowHosts: [],
    vapidPublicKey: null,
    announcements: createAnnouncementStore(h.db),
    crisis: createCrisisStore(h.db),
    responders: createResponderReader(h.db),
  });
  await app.start();
  base = `http://127.0.0.1:${(app.public.server.address() as AddressInfo).port}`;
  stop = async () => {
    await app.stop();
    await h.stop();
  };
}, 60_000);
afterAll(() => stop());
beforeEach(async () => {
  await h.db.$executeRawUnsafe(
    'truncate recipient, preference, group_member, notification, announcement cascade',
  );
  await h.db.$executeRawUnsafe('truncate kit.outbox_event');
});

test('the fourth announcement in a day is 429, one language is 422, everyone needs a fresh session', async () => {
  for (let n = 0; n < 3; n++) expect((await call('POST', A, draft())).status).toBe(201);
  const over = await call('POST', A, draft());
  expect(over.status).toBe(429);
  expect(((await over.json()) as { code: string }).code).toBe('notify.announcement_limit');
  await h.db.announcement.deleteMany();
  expect((await call('POST', A, draft({ title: { en: 'Only English' } }))).status).toBe(422);
  const stale = await call('POST', A, draft({ audience: 'everyone' }), 3600);
  expect(stale.status).toBe(403);
  expect(((await stale.json()) as { code: string }).code).toBe('auth.reauth_required');
  expect((await call('POST', A, draft({ audience: 'everyone' }))).status).toBe(201);
});

test('a replayed create with the same key returns the first answer and makes one announcement', async () => {
  const send = async () =>
    fetch(`${base}${A}`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${await token('adm')}`,
        'content-type': 'application/json',
        'idempotency-key': 'replay-announce-1',
      },
      body: JSON.stringify(draft()),
    });
  const [first, second] = [await send(), await send()];
  expect(first.status).toBe(201);
  expect(second.status).toBe(201);
  expect(await second.json()).toEqual(await first.json());
  expect(await h.db.announcement.count()).toBe(1);
});

test('preview counts exactly, skips suspended people and cancel stops a scheduled send', async () => {
  const [a, b] = [await person(['responder']), await person(['responder'])];
  await person(['responder']);
  await h.db.recipient.update({ where: { userId: b }, data: { suspended: true } });
  await person(['facilitator']);
  const preview = await call('POST', `${A}/preview`, { audience: 'responders' });
  expect(await preview.json()).toEqual({ audienceCount: 2 });
  const later = new Date(Date.now() + 3_600_000).toISOString();
  const made = (await (await call('POST', A, draft({ sendAt: later }))).json()) as { id: string };
  expect((await call('DELETE', `${A}/${made.id}`)).status).toBe(204);
  expect((await call('DELETE', `${A}/${made.id}`)).status).toBe(409);
  expect(await sendDue(createAnnouncementStore(h.db), new Date(Date.now() + 7_200_000))).toBe(0);
  expect(await mine(a)).toHaveLength(0);
  expect(await auditActions(made.id)).toEqual(['announcement.cancelled', 'announcement.created']);
});

test('an email opt-out gets in-app only unless the announcement is service', async () => {
  const opted = await person(['responder']);
  const open = await person(['responder']);
  await h.db.preference.create({
    data: { userId: opted, categories: { announcements: { email: false, push: false } } },
  });
  const channelsOf = async (u: string) => (await mine(u))[0]!.tasks.map((t) => t.channel);
  await call('POST', A, draft());
  expect(await channelsOf(opted)).toEqual([]);
  expect(await channelsOf(open)).toEqual(['email']);
  await h.db.notification.deleteMany();
  await h.db.announcement.deleteMany();
  await call('POST', A, draft({ service: true }));
  expect(await channelsOf(opted)).toEqual(['email']);
  const inapp = await call('POST', A, draft({ channels: ['in_app'] }));
  expect(inapp.status).toBe(201);
  expect((await mine(open)).flatMap((n) => n.tasks)).toHaveLength(1);
});

test('a suspended person gets nothing until restored, and a restored one is reachable again', async () => {
  const u = await person(['responder']);
  const e = await h.publish(UserSuspended, u, 5, { userId: u });
  await waitFor(() => h.processed(e.id));
  await call('POST', A, draft());
  expect(await mine(u)).toHaveLength(0);
  const r = await h.publish(UserRestored, u, 6, { userId: u });
  await waitFor(() => h.processed(r.id));
  await call('POST', A, draft());
  expect(await mine(u)).toHaveLength(1);
});

test('a due announcement sends once even with two loop instances', async () => {
  const u = await person(['responder']);
  const past = new Date(Date.now() - 1000);
  const row = await h.db.announcement.create({
    data: {
      title: text,
      body: text,
      audience: 'responders',
      channels: ['in_app'],
      sendAt: past,
      createdBy: 'adm',
    },
  });
  const store = createAnnouncementStore(h.db);
  const sent = await Promise.all([sendDue(store, new Date()), sendDue(store, new Date())]);
  expect(sent.reduce((a, b) => a + b, 0)).toBe(1);
  expect(await mine(u)).toHaveLength(1);
  expect(await auditActions(row.id)).toEqual(['announcement.sent']);
});

test('a suspended admin does not count for the second-admin rule', async () => {
  const [ann, bob] = [await person(['admin']), await person(['admin'])];
  const store = createCrisisStore(h.db);
  expect(await store.tx((tx) => tx.adminsExcluding(ann))).toBe(1);
  await h.db.recipient.update({ where: { userId: bob }, data: { suspended: true } });
  expect(await store.tx((tx) => tx.adminsExcluding(ann))).toBe(0);
  expect(await store.tx((tx) => tx.isAdmin(bob))).toBe(false);
});

test('a staff move gives one moved notice, a staff removal one removed notice, an add or normal leave none', async () => {
  const [mover, removed, added, other] = [
    await person(),
    await person(),
    await person(),
    await person(),
  ];
  const g = randomUUID();
  const at = new Date().toISOString();
  const left = (userId: string, reason: 'left' | 'rematched', byAdmin: boolean) =>
    h.publish(MembershipLeft, userId, 2, {
      groupId: g,
      userId,
      leftAt: at,
      reason,
      ...(byAdmin && { byAdmin: true as const }),
    });
  const joined = (userId: string) =>
    h.publish(MembershipJoined, userId, 3, {
      groupId: randomUUID(),
      userId,
      joinedAt: at,
      assessmentId: 'a',
      assessmentCompletedAt: at,
      byAdmin: true,
    });
  const events = [
    await left(other, 'left', false),
    await left(removed, 'left', true),
    await left(mover, 'rematched', true),
    await joined(mover),
    await joined(added),
  ];
  for (const e of events) await waitFor(() => h.processed(e.id));
  const kinds = (await h.db.notification.findMany({ select: { userId: true, kind: true } }))
    .map((n) => `${n.userId === mover ? 'mover' : 'removed'}:${n.kind}`)
    .sort();
  expect(kinds).toEqual(['mover:moved_by_staff', 'removed:removed_by_staff']);
});

test('one failing announcement does not block later ones and is not retried inside its lease', async () => {
  const u = await person(['responder']);
  const row = (audience: string, sendAt: Date) =>
    h.db.announcement.create({
      data: { title: text, body: text, audience, channels: ['in_app'], sendAt, createdBy: 'adm' },
    });
  await row('everyone', new Date(Date.now() - 2000));
  const good = await row('responders', new Date(Date.now() - 1000));
  const real = createAnnouncementStore(h.db);
  const store = {
    ...real,
    audience: (a: Parameters<typeof real.audience>[0]) =>
      a === 'everyone' ? Promise.reject(new Error('boom')) : real.audience(a),
  };
  const errors: unknown[] = [];
  expect(await sendDue(store, new Date(), (e) => errors.push(e))).toBe(1);
  expect(errors).toHaveLength(1);
  expect(await mine(u)).toHaveLength(1);
  expect(await auditActions(good.id)).toEqual(['announcement.sent']);
  await sendDue(store, new Date(), (e) => errors.push(e));
  expect(errors).toHaveLength(1);
});

test('delivery runs in chunks and a retry after a partial send does not double-deliver', async () => {
  const ids = Array.from({ length: CHUNK * 2 + 50 }, () => randomUUID());
  await h.db.recipient.createMany({
    data: ids.map((userId) => ({ userId, roles: ['responder'], email: `${userId}@x.test` })),
  });
  const row = await h.db.announcement.create({
    data: {
      title: text,
      body: text,
      audience: 'responders',
      channels: ['in_app'],
      sendAt: new Date(Date.now() - 1000),
      createdBy: 'adm',
    },
  });
  const real = createAnnouncementStore(h.db);
  let calls = 0;
  const flaky = {
    ...real,
    tx: ((work: never) =>
      ++calls === 2 ? Promise.reject(new Error('boom')) : real.tx(work)) as typeof real.tx,
  };
  expect(await sendDue(flaky, new Date())).toBe(0);
  expect(await h.db.notification.count({ where: { kind: 'announcement' } })).toBe(CHUNK);
  expect(await h.db.announcement.findUnique({ where: { id: row.id } })).toMatchObject({
    sentAt: null,
  });
  expect(await sendDue(real, new Date(Date.now() + 10 * 60_000))).toBe(1);
  expect(await h.db.notification.count({ where: { kind: 'announcement' } })).toBe(ids.length);
  expect(await auditActions(row.id)).toEqual(['announcement.sent']);
});

test('suspended responders are not reachable in the responders view', async () => {
  const [a, b] = [await person(['responder']), await person(['responder'])];
  await h.db.recipient.update({ where: { userId: b }, data: { suspended: true } });
  const list = await createResponderReader(h.db).list();
  expect(list.map((r) => r.userId)).toEqual([a]);
});

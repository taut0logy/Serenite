import { randomBytes, randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import {
  createLogger,
  createService,
  createUserTokenVerifier,
  userAuth,
} from '@serenite/service-kit';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type CryptoKey } from 'jose';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { registerHttp } from '../../src/http/app.js';
import { createAnnouncementStore } from '../../src/infrastructure/prisma-announcement-store.js';
import { createCrisisStore } from '../../src/infrastructure/prisma-crisis-store.js';
import { createResponderReader } from '../../src/infrastructure/prisma-responder-reader.js';
import { createDeviceStore } from '../../src/infrastructure/prisma-device-store.js';
import { createInboxReader } from '../../src/infrastructure/prisma-inbox-reader.js';
import { createPreferenceStore } from '../../src/infrastructure/prisma-preference-store.js';
import { startNotify, type Harness } from './harness.js';

const HOST = 'push.example.test';
type PrefsView = {
  version: number;
  staff: boolean;
  timeZone: string;
  locale: string;
  quietHours: unknown;
  categories: Record<string, { email: boolean; push: boolean } | undefined>;
};
const logs: string[] = [];
let h: Harness;
let stop: () => Promise<void>;
let base: string;
let signKey: CryptoKey;

const token = (userId: string, roles: string[]) =>
  new SignJWT({ sid: `s-${userId}`, roles, auth_time: Math.floor(Date.now() / 1000), amr: ['pwd'] })
    .setProtectedHeader({ alg: 'EdDSA', kid: 'k1' })
    .setSubject(userId)
    .setIssuer('auth')
    .setAudience('serenite-api')
    .setIssuedAt()
    .setExpirationTime('10m')
    .sign(signKey);

const call = async (
  userId: string | null,
  method: string,
  path: string,
  body?: unknown,
  roles = ['user'],
) =>
  fetch(`${base}${path}`, {
    method,
    headers: {
      ...(userId && { authorization: `Bearer ${await token(userId, roles)}` }),
      ...(body !== undefined && { 'content-type': 'application/json' }),
    },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });

const user = () => `user-${randomUUID()}`;
const device = (n = randomUUID()) => ({
  kind: 'webpush',
  endpoint: `https://${HOST}/send/${n}`,
  keys: {
    p256dh: randomBytes(65).toString('base64url'),
    auth: randomBytes(16).toString('base64url'),
  },
});
const seed = (userId: string, n: number) =>
  Promise.all(
    Array.from({ length: n }, (_, i) =>
      h.db.notification.create({
        data: {
          userId,
          kind: 'support_reply',
          ref: {},
          dedupeKey: `k${i}-${randomUUID()}`,
          createdAt: new Date(Date.now() - (n - i) * 1000),
        },
      }),
    ),
  );
const prefs = (over: Record<string, unknown> = {}) => ({
  categories: {
    sessions: { email: false, push: true },
    checkins: { email: true, push: true },
    support: { email: false, push: true },
    suggestions: { email: false, push: false },
  },
  quietHours: { start: '22:00', end: '07:00' },
  timeZone: 'Asia/Dhaka',
  locale: 'bn',
  version: 0,
  ...over,
});

beforeAll(async () => {
  h = await startNotify('notify_api', { rows: [] });
  const pair = await generateKeyPair('EdDSA');
  signKey = pair.privateKey;
  const keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(pair.publicKey)), kid: 'k1' }] });
  const app = await createService({
    name: 'notify',
    publicPort: 0,
    internalPort: 0,
    logger: createLogger({
      service: 'notify',
      level: 'info',
      destination: { write: (l: string) => void logs.push(l) },
    }),
    sensitiveRoutes: ['/v1/notifications/devices'],
  });
  userAuth(app.public, createUserTokenVerifier({ keys }));
  registerHttp(app.public, {
    sql: h.db,
    inbox: createInboxReader(h.db),
    preferences: createPreferenceStore(h.db),
    devices: createDeviceStore(h.db),
    allowHosts: [HOST],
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

test('no token is 401; user A cannot list, read or delete user B items or devices', async () => {
  const [a, b] = [user(), user()];
  expect((await call(null, 'GET', '/v1/notifications')).status).toBe(401);
  const [mine] = await seed(a, 1);
  const theirs = (await seed(b, 2)).map((n) => n.id);
  const listed = (await (await call(a, 'GET', '/v1/notifications')).json()) as {
    items: Array<{ id: string }>;
  };
  expect(listed.items.map((i) => i.id)).toEqual([mine!.id]);
  expect((await call(a, 'POST', '/v1/notifications/read', { ids: theirs })).status).toBe(204);
  expect(await h.db.notification.count({ where: { userId: b, readAt: null } })).toBe(2);
  const cursorOfB = await call(a, 'GET', `/v1/notifications?cursor=${theirs[0]}`);
  expect(((await cursorOfB.json()) as { items: unknown[] }).items).toEqual([]);

  const made = (await (await call(b, 'POST', '/v1/notifications/devices', device())).json()) as {
    id: string;
  };
  expect((await call(a, 'DELETE', `/v1/notifications/devices/${made.id}`)).status).toBe(404);
  expect(
    ((await (await call(a, 'GET', '/v1/notifications/devices')).json()) as { items: unknown[] })
      .items,
  ).toEqual([]);
  expect((await call(b, 'DELETE', `/v1/notifications/devices/${made.id}`)).status).toBe(204);
});

test('list pages newest first with a cursor; summary counts unread; read all clears it', async () => {
  const u = user();
  const rows = await seed(u, 5);
  const newest = [...rows].reverse().map((r) => r.id);
  const page1 = (await (await call(u, 'GET', '/v1/notifications?limit=2')).json()) as {
    items: Array<{ id: string; readAt: string | null }>;
    nextCursor: string | null;
  };
  expect(page1.items.map((i) => i.id)).toEqual(newest.slice(0, 2));
  const page2 = (await (
    await call(u, 'GET', `/v1/notifications?limit=50&cursor=${page1.nextCursor}`)
  ).json()) as {
    items: Array<{ id: string }>;
    nextCursor: string | null;
  };
  expect(page2.items.map((i) => i.id)).toEqual(newest.slice(2));
  expect(page2.nextCursor).toBeNull();
  const unread = async () =>
    ((await (await call(u, 'GET', '/v1/notifications/summary')).json()) as { unread: number })
      .unread;
  expect(await unread()).toBe(5);
  await call(u, 'POST', '/v1/notifications/read', { ids: [newest[0]] });
  expect(await unread()).toBe(4);
  expect((await call(u, 'POST', '/v1/notifications/read', { all: true })).status).toBe(204);
  expect(await unread()).toBe(0);
  expect((await call(u, 'POST', '/v1/notifications/read', { ids: [] })).status).toBe(400);
});

test('PUT defaults without a saved row sets locale bn and Asia/Dhaka, a second PUT with en changes nothing; no token is 401', async () => {
  const u = user();
  const url = '/v1/notifications/preferences/defaults';
  const view = async () =>
    (await (await call(u, 'GET', '/v1/notifications/preferences')).json()) as PrefsView;
  expect((await call(u, 'PUT', url, { locale: 'bn', timeZone: 'Asia/Dhaka' })).status).toBe(204);
  expect(await view()).toMatchObject({ locale: 'bn', timeZone: 'Asia/Dhaka', version: 0 });
  expect((await call(u, 'PUT', url, { locale: 'en', timeZone: 'UTC' })).status).toBe(204);
  expect(await view()).toMatchObject({ locale: 'bn', timeZone: 'Asia/Dhaka', version: 0 });
  expect((await call(u, 'PUT', url, { locale: 'en', timeZone: 'Mars/Base' })).status).toBe(422);
  expect((await call(null, 'PUT', url, { locale: 'bn', timeZone: 'UTC' })).status).toBe(401);
});

test('PUT defaults after a saved preference leaves the saved locale, time zone and version unchanged', async () => {
  const u = user();
  await call(u, 'PUT', '/v1/notifications/preferences', prefs({ locale: 'en', timeZone: 'UTC' }));
  const url = '/v1/notifications/preferences/defaults';
  expect((await call(u, 'PUT', url, { locale: 'bn', timeZone: 'Asia/Dhaka' })).status).toBe(204);
  const after = (await (await call(u, 'GET', '/v1/notifications/preferences')).json()) as PrefsView;
  expect(after).toMatchObject({ locale: 'en', timeZone: 'UTC', version: 1 });
});

test('preferences round trip; a stale version is 409; an unknown zone is 422; a non-staff staff category is 422', async () => {
  const u = user();
  const first = (await (await call(u, 'GET', '/v1/notifications/preferences')).json()) as PrefsView;
  expect(first.version).toBe(0);
  expect(first.staff).toBe(false);
  expect(first.categories.staff).toBeUndefined();
  const saved = await call(u, 'PUT', '/v1/notifications/preferences', prefs());
  expect(saved.status).toBe(200);
  expect(((await saved.json()) as { version: number }).version).toBe(1);
  const again = (await (await call(u, 'GET', '/v1/notifications/preferences')).json()) as PrefsView;
  expect(again).toMatchObject({
    version: 1,
    timeZone: 'Asia/Dhaka',
    locale: 'bn',
    quietHours: { start: '22:00', end: '07:00' },
  });
  expect(again.categories.sessions).toEqual({ email: false, push: true });
  expect(
    (await call(u, 'PUT', '/v1/notifications/preferences', prefs({ version: 0 }))).status,
  ).toBe(409);
  expect(
    (
      await call(
        u,
        'PUT',
        '/v1/notifications/preferences',
        prefs({ version: 1, timeZone: 'Mars/Base' }),
      )
    ).status,
  ).toBe(422);
  expect(
    (
      await call(
        u,
        'PUT',
        '/v1/notifications/preferences',
        prefs({ version: 1, quietHours: { start: '25:00', end: '07:00' } }),
      )
    ).status,
  ).toBe(422);
  const withStaff = prefs({ version: 1 });
  (withStaff.categories as Record<string, unknown>)['staff'] = { push: false };
  expect((await call(u, 'PUT', '/v1/notifications/preferences', withStaff)).status).toBe(422);
  const r = user();
  const staffView = (await (
    await call(r, 'GET', '/v1/notifications/preferences', undefined, ['responder'])
  ).json()) as PrefsView;
  expect(staffView.staff).toBe(true);
  expect(staffView.categories.staff).toEqual({ email: true, push: true });
  const ok = await call(r, 'PUT', '/v1/notifications/preferences', { ...withStaff, version: 0 }, [
    'responder',
  ]);
  expect(ok.status).toBe(200);
  expect(((await ok.json()) as PrefsView).categories.staff).toEqual({
    email: true,
    push: false,
  });
  expect((await call(u, 'GET', '/v1/notifications/push-key')).status).toBe(503);
});

test('device upsert by endpoint moves a device from user A to user B; the eleventh device drops the oldest', async () => {
  const [a, b] = [user(), user()];
  const shared = device();
  const first = (await (await call(a, 'POST', '/v1/notifications/devices', shared)).json()) as {
    id: string;
  };
  const note = await h.db.notification.create({
    data: { userId: a, kind: 'support_reply', ref: {}, dedupeKey: randomUUID() },
  });
  await h.db.deliveryTask.create({
    data: { notificationId: note.id, channel: 'push', deviceId: first.id },
  });
  const moved = await call(b, 'POST', '/v1/notifications/devices', shared);
  expect(moved.status).toBe(201);
  expect(((await moved.json()) as { id: string }).id).toBe(first.id);
  expect(await h.db.pushDevice.count({ where: { userId: a } })).toBe(0);
  expect(await h.db.pushDevice.count({ where: { userId: b } })).toBe(1);
  expect(await h.db.deliveryTask.count({ where: { deviceId: first.id, status: 'pending' } })).toBe(
    0,
  );

  const ids: string[] = [];
  for (let i = 0; i < 11; i++) {
    const res = await call(a, 'POST', '/v1/notifications/devices', device());
    ids.push(((await res.json()) as { id: string }).id);
  }
  const list = (await (await call(a, 'GET', '/v1/notifications/devices')).json()) as {
    items: Array<{ id: string }>;
  };
  expect(list.items).toHaveLength(10);
  expect(list.items.map((d) => d.id)).not.toContain(ids[0]);
  expect(list.items.map((d) => d.id)).toContain(ids[10]);
});

test('a device endpoint on a host outside the allow list or with short keys is 422 or 400', async () => {
  const u = user();
  const bad = (endpoint: string) =>
    call(u, 'POST', '/v1/notifications/devices', { ...device(), endpoint });
  expect((await bad('https://169.254.169.254/latest')).status).toBe(422);
  expect((await bad(`http://${HOST}/x`)).status).toBe(422);
  expect((await bad(`https://${HOST}:8443/x`)).status).toBe(422);
  const short = {
    ...device(),
    keys: {
      p256dh: randomBytes(32).toString('base64url'),
      auth: randomBytes(16).toString('base64url'),
    },
  };
  expect((await call(u, 'POST', '/v1/notifications/devices', short)).status).toBe(400);
  expect(await h.db.pushDevice.count({ where: { userId: u } })).toBe(0);
});

test('responses and logs never contain p256dh, auth or the endpoint', async () => {
  const u = user();
  const d = device();
  const texts = [
    await (await call(u, 'POST', '/v1/notifications/devices', d)).text(),
    await (await call(u, 'GET', '/v1/notifications/devices')).text(),
    await (
      await call(u, 'POST', '/v1/notifications/devices', { ...d, endpoint: 'https://evil.test/x' })
    ).text(),
    ...logs,
  ].join('\n');
  for (const secret of [d.keys.p256dh, d.keys.auth, d.endpoint])
    expect(texts).not.toContain(secret);
  expect(texts).not.toContain('evil.test');
});

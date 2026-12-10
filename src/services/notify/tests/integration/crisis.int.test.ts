import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { CRISIS_RESOURCES } from '@serenite/crisis';
import {
  createLogger,
  createService,
  createUserTokenVerifier,
  userAuth,
} from '@serenite/service-kit';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type CryptoKey } from 'jose';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { activateDue, cancelCrisis } from '../../src/application/crisis-numbers.js';
import { registerHttp } from '../../src/http/app.js';
import { createAnnouncementStore } from '../../src/infrastructure/prisma-announcement-store.js';
import { createCrisisStore } from '../../src/infrastructure/prisma-crisis-store.js';
import { createDeviceStore } from '../../src/infrastructure/prisma-device-store.js';
import { createInboxReader } from '../../src/infrastructure/prisma-inbox-reader.js';
import { createPreferenceStore } from '../../src/infrastructure/prisma-preference-store.js';
import { createResponderReader } from '../../src/infrastructure/prisma-responder-reader.js';
import { startNotify, type Harness } from './harness.js';

let h: Harness;
let stop: () => Promise<void>;
let base: string;
let signKey: CryptoKey;

const token = (userId: string, o: { amr?: string[]; age?: number } = {}) =>
  new SignJWT({
    sid: `s-${userId}`,
    roles: ['admin'],
    auth_time: Math.floor(Date.now() / 1000) - (o.age ?? 0),
    amr: o.amr ?? ['pwd', 'otp'],
  })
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
  o: { amr?: string[]; age?: number; key?: boolean } = {},
) =>
  fetch(`${base}${path}`, {
    method,
    headers: {
      ...(userId && { authorization: `Bearer ${await token(userId, o)}` }),
      ...(body !== undefined && { 'content-type': 'application/json' }),
      ...(method !== 'GET' && o.key !== false && { 'idempotency-key': randomUUID() }),
    },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });

const A = '/v1/notifications/admin/crisis';
const entry = { id: 'line', name: { en: 'Line', bn: 'লাইন' }, number: '1234', kind: 'crisis' };
const body = { reason: 'called them', verifiedOn: '2026-12-09' };
const person = (userId: string, roles: string[]) =>
  h.db.recipient.create({ data: { userId, roles, name: userId, email: `${userId}@x.test` } });
const json = async <T>(r: Response) => (await r.json()) as T;
type Version = { id: string; status: string };

beforeAll(async () => {
  h = await startNotify('notify_crisis', { rows: [] });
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

test('the public route serves the package list until a version is active', async () => {
  const res = await call(null, 'GET', '/v1/crisis-resources');
  expect(res.headers.get('cache-control')).toBe('public, max-age=60');
  const { entries } = await json<{ entries: Array<{ number: string }> }>(res);
  expect(entries.map((e) => e.number)).toEqual(CRISIS_RESOURCES.map((r) => r.number));
});

test('admin routes need the admin role, 2FA and, for signing, a fresh session', async () => {
  expect((await call(null, 'GET', A)).status).toBe(401);
  const plain = await fetch(`${base}${A}`, {
    headers: {
      authorization: `Bearer ${await new SignJWT({ sid: 's', roles: ['responder'], auth_time: 1, amr: ['pwd', 'otp'] }).setProtectedHeader({ alg: 'EdDSA', kid: 'k1' }).setSubject('u').setIssuer('auth').setAudience('serenite-api').setIssuedAt().setExpirationTime('5m').sign(signKey)}`,
    },
  });
  expect(plain.status).toBe(403);
  expect((await call('adm', 'GET', A, undefined, { amr: ['pwd'] })).status).toBe(403);
  expect((await call('adm', 'POST', A, { entries: [entry] }, { key: false })).status).toBe(400);
  const draft = await json<Version>(await call('adm', 'POST', A, { entries: [entry] }));
  const stale = await call('adm', 'POST', `${A}/${draft.id}/sign`, body, { age: 3600 });
  expect(stale.status).toBe(403);
  expect((await json<{ code: string }>(stale)).code).toBe('auth.reauth_required');
});

test('a draft missing a bn name is 422', async () => {
  const bad = { ...entry, name: { en: 'Line' } };
  expect((await call('adm', 'POST', A, { entries: [bad] })).status).toBe(422);
});

test('two admins: the drafter cannot sign, the other admin activates, public route and audit follow', async () => {
  await person('ann', ['admin']);
  await person('bob', ['admin']);
  const d = await json<Version>(await call('ann', 'POST', A, { entries: [entry] }));
  const self = await call('ann', 'POST', `${A}/${d.id}/sign`, body);
  expect(self.status).toBe(409);
  expect((await json<{ code: string }>(self)).code).toBe('crisis.second_admin_required');
  expect((await call('bob', 'POST', `${A}/${d.id}/sign`, body)).status).toBe(200);
  const pub = await json<{ entries: Array<{ number: string }>; verifiedOn: string }>(
    await call(null, 'GET', '/v1/crisis-resources'),
  );
  expect(pub.entries.map((e) => e.number)).toEqual(['1234']);
  expect(pub.verifiedOn).toBe('2026-12-09');
  const listed = await json<{ active: Version }>(await call('bob', 'GET', A));
  expect(listed.active.id).toBe(d.id);
  const types = await h.db.$queryRawUnsafe<Array<{ action: string }>>(
    `select envelope->'data'->>'action' as action from kit.outbox_event where subject = $1`,
    d.id,
  );
  expect(types.map((t) => t.action).sort()).toEqual([
    'crisis.activated',
    'crisis.drafted',
    'crisis.signed',
  ]);
});

test('two activations racing leave exactly one active row', async () => {
  const store = createCrisisStore(h.db);
  const past = new Date(Date.now() - 1000);
  const ids = await Promise.all(
    [1, 2, 3].map(
      async (n) =>
        (
          await h.db.crisisVersion.create({
            data: {
              entries: [{ ...entry, number: `90${n}` }],
              draftedBy: 'ann',
              status: 'pending',
              liveAt: past,
            },
          })
        ).id,
    ),
  );
  await Promise.all([activateDue(store, new Date()), activateDue(store, new Date())]);
  expect(await h.db.crisisVersion.count({ where: { status: 'active' } })).toBe(1);
  expect(await h.db.crisisVersion.count({ where: { id: { in: ids }, status: 'pending' } })).toBe(0);
});

test('a malformed stored entry still gives a 200 with the package list', async () => {
  const active = (await h.db.crisisVersion.findFirst({ where: { status: 'active' } }))!;
  await h.db.crisisVersion.update({ where: { id: active.id }, data: { entries: [{ id: 'x' }] } });
  const res = await call(null, 'GET', '/v1/crisis-resources');
  await h.db.crisisVersion.update({ where: { id: active.id }, data: { entries: active.entries! } });
  expect(res.status).toBe(200);
  expect(res.headers.get('cache-control')).toBe('public, max-age=15');
  const { entries } = await json<{ entries: Array<{ number: string }> }>(res);
  expect(entries.map((e) => e.number)).toEqual(CRISIS_RESOURCES.map((r) => r.number));
});

test('a draft with no emergency or crisis line is 422', async () => {
  const health = { ...entry, kind: 'health' };
  expect((await call('adm', 'POST', A, { entries: [health] })).status).toBe(422);
});

test('cancel racing the activation loop ends consistent: cancelled or active, never both', async () => {
  await person('sig', ['admin']);
  const store = createCrisisStore(h.db);
  const row = await h.db.crisisVersion.create({
    data: {
      entries: [entry],
      draftedBy: 'sig',
      signedBy: 'sig',
      status: 'pending',
      liveAt: new Date(Date.now() - 1000),
    },
  });
  const [cancelled] = await Promise.allSettled([
    cancelCrisis(store, { actorId: 'ann', requestId: 'r' }, row.id, 'oops', new Date()),
    activateDue(store, new Date()),
  ]);
  const after = (await h.db.crisisVersion.findUnique({ where: { id: row.id } }))!;
  expect(after.status).toBe(cancelled.status === 'fulfilled' ? 'cancelled' : 'active');
  expect(await h.db.crisisVersion.count({ where: { status: 'active' } })).toBeLessThanOrEqual(1);
});

test('responders: stale push or a suppressed address is unreachable; fewerThanTwo follows', async () => {
  const day = 24 * 3_600_000;
  await person('r1', ['responder']);
  await person('r2', ['responder']);
  await h.db.pushDevice.create({
    data: {
      userId: 'r1',
      endpoint: 'https://p.test/1',
      p256dh: 'x',
      auth: 'y',
      lastSuccessAt: new Date(Date.now() - 60 * day),
    },
  });
  await h.db.emailSuppression.create({ data: { address: 'r1@x.test', reason: 'bounce' } });
  await h.db.emailSuppression.create({ data: { address: 'r2@x.test', reason: 'bounce' } });
  type Res = {
    responders: Array<{
      userId: string;
      push: boolean;
      email: boolean;
      lastActiveAt: string | null;
    }>;
    fewerThanTwo: boolean;
  };
  const get = async () => json<Res>(await call('ann', 'GET', '/v1/notifications/admin/responders'));
  const bad = await get();
  expect(bad.fewerThanTwo).toBe(true);
  for (const r of bad.responders) expect([r.push, r.email]).toEqual([false, false]);
  await h.db.emailSuppression.deleteMany();
  await h.db.pushDevice.updateMany({ data: { lastSuccessAt: new Date() } });
  const good = await get();
  expect(good.fewerThanTwo).toBe(false);
  const r1 = good.responders.find((r) => r.userId === 'r1')!;
  expect([r1.push, r1.email, r1.lastActiveAt === null]).toEqual([true, true, false]);
});

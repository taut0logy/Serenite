import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { changeRole } from '../../src/application/change-role.js';
import { createAdminUsers } from '../../src/infrastructure/prisma-admin-users.js';
import { startAuth, waitFor, type Harness } from './harness.js';

let h: Harness;
let admin: Awaited<ReturnType<Harness['adminSession']>>;
const call = (method: string, path: string, body?: unknown, token = admin.token) =>
  h.adminCall(token, method, path, body);
const reason = { reason: 'ticket 42' };
const audits = (targetId: string, action: string) =>
  h.db.auditEntry.findMany({ where: { targetId, action } });

beforeAll(async () => {
  h = await startAuth('auth_test_admin_users');
  admin = await h.adminSession('root-admin@example.com');
}, 60_000);
afterAll(() => h?.stop());

test('the plugin endpoints are not reachable, our routes are', async () => {
  for (const path of ['/admin/list-users', '/admin/get-user?id=x', '/ADMIN/list-users']) {
    expect((await h.call(path, { cookie: admin.cookie })).status).toBe(404);
  }
  expect(
    (
      await h.call('/admin/set-role', {
        body: { userId: admin.userId, role: 'user' },
        cookie: admin.cookie,
      })
    ).status,
  ).toBe(404);
  expect((await call('GET', '/users')).status).toBe(200);
});

test('list filters by text, role and status and shows one person with sessions', async () => {
  const ana = await h.verifiedSession('list-ana@example.com');
  await h.verifiedSession('list-bob@example.com');
  await h.db.user.update({ where: { id: ana.userId }, data: { role: 'user,responder' } });
  const list = async (query: string) =>
    ((await (await call('GET', `/users?${query}`)).json()) as { items: { email: string }[] }).items;
  expect((await list('q=LIST-ANA')).map((u) => u.email)).toEqual(['list-ana@example.com']);
  expect((await list('role=responder')).map((u) => u.email)).toEqual(['list-ana@example.com']);
  expect((await list('status=suspended')).length).toBe(0);
  expect((await list('q=list-')).length).toBe(2);

  const one = (await (await call('GET', `/users/${ana.userId}`)).json()) as Record<string, unknown>;
  expect(one).toMatchObject({
    email: 'list-ana@example.com',
    roles: ['user', 'responder'],
    status: 'active',
  });
  expect(one['lastSignInAt']).not.toBeNull();
  expect((one['sessions'] as unknown[]).length).toBe(1);
  expect((await call('GET', '/users/nope')).status).toBe(404);
});

test('fresh routes demand a recent sign-in and every mutation needs a key and a reason', async () => {
  const stale = await h.adminSession('stale-admin@example.com', 20 * 60 * 1000);
  const target = await h.verifiedSession('fresh-target@example.com');
  const res = await call(
    'PUT',
    `/users/${target.userId}/roles`,
    { roles: ['user'], ...reason },
    stale.token,
  );
  expect(await res.json()).toMatchObject({ status: 403, code: 'auth.reauth_required' });

  const noKey = await fetch(`${h.base}/v1/auth/admin/users/${target.userId}/sign-out`, {
    method: 'POST',
    headers: { authorization: `Bearer ${admin.token}`, 'content-type': 'application/json' },
    body: JSON.stringify(reason),
  });
  expect(await noKey.json()).toMatchObject({ code: 'idempotency.key_required' });
  expect((await call('POST', `/users/${target.userId}/sign-out`, {})).status).toBe(400);
  expect(
    (await call('POST', `/users/${target.userId}/sign-out`, { reason: 'x'.repeat(501) })).status,
  ).toBe(400);
});

test('suspension revokes live tokens, blocks sign-in, notifies and restore undoes it', async () => {
  const target = await h.verifiedSession('suspend-me@example.com');
  const token = await h.accessToken(target.cookie);
  expect(await h.verifier(token)).toBeTruthy();

  const res = await call('POST', `/users/${target.userId}/suspend`, reason);
  expect(res.status).toBe(204);
  await waitFor(() =>
    h.verifier(token).then(
      () => false,
      () => true,
    ),
  );
  expect((await h.signIn('suspend-me@example.com')).status).toBe(403);
  expect((await h.events('auth.user.suspended.v1')).map((e) => e.subject)).toContain(target.userId);
  expect(
    (await h.outbox('suspend-me@example.com')).map((r) => r.envelope.data['template']),
  ).toContain('account-suspended');
  const detail = (await (await call('GET', `/users/${target.userId}`)).json()) as {
    status: string;
  };
  expect(detail.status).toBe('suspended');
  expect(
    (await call('GET', '/users?status=suspended').then((r) => r.json())) as object,
  ).toMatchObject({
    items: [{ id: target.userId }],
  });

  expect((await call('POST', `/users/${target.userId}/restore`, reason)).status).toBe(204);
  expect((await h.signIn('suspend-me@example.com')).status).toBe(200);
  expect((await h.events('auth.user.restored.v1')).map((e) => e.subject)).toContain(target.userId);
  expect((await call('POST', `/users/${target.userId}/restore`, reason)).status).toBe(409);
  expect(await audits(target.userId, 'user.suspended')).toHaveLength(1);
  expect(await audits(target.userId, 'user.restored')).toHaveLength(1);
});

test('self actions are refused', async () => {
  for (const [method, path, body] of [
    ['PUT', `/users/${admin.userId}/roles`, { roles: ['user'], ...reason }],
    ['POST', `/users/${admin.userId}/suspend`, reason],
    ['DELETE', `/users/${admin.userId}`, { ...reason, confirmEmail: 'root-admin@example.com' }],
  ] as const) {
    const res = await call(method, path, body);
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: 'admin.self_action' });
  }
  expect(await h.db.auditEntry.count({ where: { targetId: admin.userId } })).toBe(0);
});

test('two admins demoting each other at once leave one admin', async () => {
  const a = await h.adminSession('race-a@example.com');
  const b = await h.adminSession('race-b@example.com');
  await h.db.user.updateMany({
    where: { id: { notIn: [a.userId, b.userId] }, role: { contains: 'admin' } },
    data: { role: 'user' },
  });
  const results = await Promise.all([
    call('PUT', `/users/${b.userId}/roles`, { roles: ['user'], ...reason }, a.token),
    call('PUT', `/users/${a.userId}/roles`, { roles: ['user'], ...reason }, b.token),
  ]);
  const bodies = await Promise.all(
    results.map(async (r) => [r.status, r.status === 204 ? null : await r.json()] as const),
  );
  expect(bodies.map(([s]) => s).sort()).toEqual([204, 409]);
  expect(bodies.find(([s]) => s === 409)![1]).toMatchObject({ code: 'admin.last_admin' });
  expect(await h.db.user.count({ where: { role: { contains: 'admin' } } })).toBe(1);
  await h.db.user.updateMany({ where: { id: admin.userId }, data: { role: 'admin' } });
});

test('a failing audit write leaves neither the change nor the row', async () => {
  const target = await h.verifiedSession('atomic@example.com');
  const users = createAdminUsers(h.db, () => new Date());
  const broken = {
    ...users,
    transaction: <T>(fn: Parameters<typeof users.transaction<T>>[0]) =>
      users.transaction((tx) => fn({ ...tx, audit: () => Promise.reject(new Error('boom')) })),
  };
  const deps = { users: broken, clock: () => new Date(), newId: randomUUID };
  await expect(
    changeRole(deps, { actorId: admin.userId, requestId: 'r', reason: 'x' }, target.userId, [
      'user',
      'responder',
    ]),
  ).rejects.toThrow('boom');
  expect((await h.db.user.findUniqueOrThrow({ where: { id: target.userId } })).role).toBe('user');
  expect(await h.db.session.count({ where: { userId: target.userId } })).toBe(1);
  expect(
    (await h.events('auth.user.roles.changed.v1')).filter((e) => e.subject === target.userId),
  ).toEqual([]);
});

test('sign-out, 2FA reset and verification resend each write one audit row', async () => {
  const target = await h.verifiedSession('multi@example.com');
  await h.db.user.update({ where: { id: target.userId }, data: { twoFactorEnabled: true } });
  await h.db.twoFactor.create({
    data: { id: randomUUID(), secret: 's', backupCodes: 'b', userId: target.userId },
  });
  expect((await call('POST', `/users/${target.userId}/reset-two-factor`, reason)).status).toBe(204);
  expect(await h.db.twoFactor.count({ where: { userId: target.userId } })).toBe(0);
  expect(
    (await h.db.user.findUniqueOrThrow({ where: { id: target.userId } })).twoFactorEnabled,
  ).toBe(false);
  expect((await h.outbox('multi@example.com')).map((r) => r.envelope.data['template'])).toContain(
    'two-factor-reset',
  );
  expect(await h.db.session.count({ where: { userId: target.userId } })).toBe(0);
  expect((await call('POST', `/users/${target.userId}/sign-out`, reason)).status).toBe(204);
  expect((await call('POST', `/users/${target.userId}/resend-verification`, reason)).status).toBe(
    409,
  );

  await h.signUp('unverified@example.com');
  const pending = await h.db.user.findUniqueOrThrow({ where: { email: 'unverified@example.com' } });
  const before = (await h.outbox('unverified@example.com')).length;
  expect((await call('POST', `/users/${pending.id}/resend-verification`, reason)).status).toBe(204);
  expect((await h.outbox('unverified@example.com')).length).toBe(before + 1);

  expect(await audits(target.userId, 'user.two_factor.reset')).toHaveLength(1);
  expect(await audits(target.userId, 'user.signed_out')).toHaveLength(1);
  expect(await audits(pending.id, 'user.verification.resent')).toHaveLength(1);
});

test('a replayed key does not repeat the action', async () => {
  const target = await h.verifiedSession('replay@example.com');
  const key = randomUUID();
  const send = () =>
    fetch(`${h.base}/v1/auth/admin/users/${target.userId}/sign-out`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${admin.token}`,
        'content-type': 'application/json',
        'idempotency-key': key,
      },
      body: JSON.stringify(reason),
    });
  expect((await send()).status).toBe(204);
  expect((await send()).status).toBe(204);
  expect(await audits(target.userId, 'user.signed_out')).toHaveLength(1);
});

test('delete needs the typed email, then runs the deletion saga', async () => {
  const target = await h.verifiedSession('goner@example.com');
  const bad = await call('DELETE', `/users/${target.userId}`, {
    ...reason,
    confirmEmail: 'other@example.com',
  });
  expect(bad.status).toBe(422);
  expect(await h.db.user.count({ where: { id: target.userId } })).toBe(1);

  const ok = await call('DELETE', `/users/${target.userId}`, {
    ...reason,
    confirmEmail: 'Goner@Example.com',
  });
  expect(ok.status).toBe(204);
  expect(await h.db.user.count({ where: { id: target.userId } })).toBe(0);
  expect((await h.events('auth.user.deleted.v1')).map((e) => e.subject)).toContain(target.userId);
  expect(await audits(target.userId, 'user.deleted')).toHaveLength(1);
  expect((await call('GET', `/users/${target.userId}`)).status).toBe(404);
});

test('the actor limit answers 429 before any idempotency claim is stored', async () => {
  const busy = await h.adminSession('busy-admin@example.com');
  const target = await h.verifiedSession('busy-target@example.com');
  const path = `/users/${target.userId}/sign-out`;
  for (let n = 0; n < 30; n++) await h.adminCall(busy.token, 'POST', path, reason);
  const key = randomUUID();
  const over = await fetch(`${h.base}/v1/auth/admin${path}`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${busy.token}`,
      'content-type': 'application/json',
      'idempotency-key': key,
    },
    body: JSON.stringify(reason),
  });
  expect(over.status).toBe(429);
  const claimed = await h.db.$queryRawUnsafe<unknown[]>(
    'select 1 from kit.idempotency_key where key = $1',
    key,
  );
  expect(claimed).toHaveLength(0);
});

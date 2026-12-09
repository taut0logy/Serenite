import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { grantRole } from '../../src/application/grant-role.js';
import { restoreExpired } from '../../src/application/restore-expired.js';
import { createAdminUsers } from '../../src/infrastructure/prisma-admin-users.js';
import { startAuth, type Harness } from './harness.js';

let h: Harness;
let now = new Date();
const deps = () => ({
  users: createAdminUsers(h.db, () => now),
  clock: () => now,
  newId: randomUUID,
});

beforeAll(async () => {
  h = await startAuth('auth_test_admin_bootstrap');
}, 60_000);
afterAll(() => h?.stop());

test('the CLI use case makes the first admin with one system audit row and an event', async () => {
  const first = await h.verifiedSession('first@example.com');
  await grantRole(deps(), { email: 'First@Example.com', role: 'admin', reason: 'bootstrap' });
  expect((await h.db.user.findUniqueOrThrow({ where: { id: first.userId } })).role).toBe(
    'user,admin',
  );
  const rows = await h.db.auditEntry.findMany({ where: { targetId: first.userId } });
  expect(rows).toMatchObject([
    { actorId: 'system', actorRole: 'system', action: 'user.role.changed', reason: 'bootstrap' },
  ]);
  expect(
    (await h.events('auth.user.roles.changed.v1')).filter((e) => e.subject === first.userId),
  ).toEqual([{ subject: first.userId, data: { userId: first.userId, roles: ['user', 'admin'] } }]);
  await expect(
    grantRole(deps(), { email: 'nobody@example.com', role: 'admin', reason: 'x' }),
  ).rejects.toThrow();
});

test('the sole active admin cannot delete themselves through the account route', async () => {
  const res = await h.call('/delete-user', {
    body: { password: 'correct-horse-battery' },
    cookie: h.cookieOf(await h.signIn('first@example.com')),
  });
  expect(res.status).toBe(409);
  expect(await res.json()).toMatchObject({ code: 'admin.last_admin' });
});

test('an admin adding a role to themselves keeps their sessions', async () => {
  const admin = await h.adminSession('self-grant@example.com');
  const url = (id: string) => `/users/${id}/roles`;
  const res = await h.adminCall(admin.token, 'PUT', url(admin.userId), {
    roles: ['user', 'responder', 'admin'],
    reason: 'self',
  });
  expect(res.status).toBe(204);
  expect(await h.db.session.count({ where: { userId: admin.userId } })).toBe(1);
});

test('a suspended user gets no token even with a live session', async () => {
  const s = await h.verifiedSession('slipped@example.com');
  await h.db.user.update({ where: { id: s.userId }, data: { banned: true } });
  expect((await h.getToken(s.cookie)).status).toBe(403);
});

test('the sweep ends a lapsed suspension once, with an event and a system audit row', async () => {
  const s = await h.verifiedSession('lapsed@example.com');
  now = new Date();
  await h.db.user.update({
    where: { id: s.userId },
    data: { banned: true, banExpires: new Date(now.getTime() + 60_000) },
  });
  expect(await restoreExpired(deps(), 'r1')).toBe(0);
  now = new Date(now.getTime() + 120_000);
  expect(await restoreExpired(deps(), 'r2')).toBe(1);
  expect(await restoreExpired(deps(), 'r3')).toBe(0);
  const user = await h.db.user.findUniqueOrThrow({ where: { id: s.userId } });
  expect([user.banned, user.banExpires, user.banReason]).toEqual([false, null, null]);
  expect((await h.events('auth.user.restored.v1')).map((e) => e.subject)).toEqual([s.userId]);
  expect(await h.db.auditEntry.findMany({ where: { targetId: s.userId } })).toMatchObject([
    { actorId: 'system', actorRole: 'system', action: 'user.restored', reason: 'suspension ended' },
  ]);
});

test('a ban that lapsed is cleared at sign-in with one event and one system audit row', async () => {
  const s = await h.verifiedSession('lazy@example.com');
  await h.db.user.update({
    where: { id: s.userId },
    data: { banned: true, banExpires: new Date(Date.now() - 60_000) },
  });
  expect((await h.signIn('lazy@example.com')).status).toBe(200);
  expect((await h.signIn('lazy@example.com')).status).toBe(200);
  expect(
    (await h.events('auth.user.restored.v1')).filter((e) => e.subject === s.userId),
  ).toHaveLength(1);
  expect(await h.db.auditEntry.findMany({ where: { targetId: s.userId } })).toMatchObject([
    { actorId: 'system', actorRole: 'system', action: 'user.restored', reason: 'suspension ended' },
  ]);
  expect(await restoreExpired(deps(), 'r4')).toBe(0);
});

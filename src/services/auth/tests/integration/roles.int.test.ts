import { afterAll, beforeAll, expect, test } from 'vitest';
import { startAuth, type Harness } from './harness.js';

let h: Harness;
let admin: { cookie: string; userId: string };
beforeAll(async () => {
  h = await startAuth('auth_test_roles');
  admin = await h.verifiedSession('admin@example.com');
  await h.db.user.update({ where: { id: admin.userId }, data: { role: 'admin' } });
}, 60_000);
afterAll(() => h?.stop());

const setRole = (cookie: string, userId: string, role: string | string[]) =>
  h.call('/admin/set-role', { body: { userId, role }, cookie });

test('non-admin cannot change roles', async () => {
  const user = await h.verifiedSession('plain@example.com');
  const res = await setRole(user.cookie, user.userId, ['admin']);
  expect(await res.json()).toMatchObject({ status: 403, code: 'auth.forbidden' });
});

test('role change publishes roles.changed, revokes sessions and shows in the token', async () => {
  const target = await h.verifiedSession('promoted@example.com');
  const sessionId = (await h.db.session.findFirstOrThrow({ where: { userId: target.userId } })).id;
  expect((await setRole(admin.cookie, target.userId, ['user', 'facilitator'])).status).toBe(200);

  expect(await h.events('auth.user.roles.changed.v1')).toEqual([
    { subject: target.userId, data: { userId: target.userId, roles: ['user', 'facilitator'] } },
  ]);
  expect((await h.events('auth.session.revoked.v1')).map((e) => e.subject)).toContain(sessionId);
  expect((await h.getToken(target.cookie)).status).toBe(401);

  const again = h.cookieOf(await h.signIn('promoted@example.com'));
  expect(await h.verifier(await h.accessToken(again))).toMatchObject({
    roles: ['user', 'facilitator'],
  });
});

test('successive role changes carry strictly increasing aggregate versions', async () => {
  const target = await h.verifiedSession('twice@example.com');
  await setRole(admin.cookie, target.userId, ['user', 'facilitator']);
  await new Promise((r) => setTimeout(r, 5));
  await setRole(admin.cookie, target.userId, ['user']);
  const rows = await h.db.$queryRawUnsafe<Array<{ v: number }>>(
    `select (envelope->>'aggregateVersion')::float8 as v from kit.outbox_event where type = 'auth.user.roles.changed.v1' and subject = $1 order by created_at, id`,
    target.userId,
  );
  expect(rows).toHaveLength(2);
  expect(rows[1]!.v).toBeGreaterThan(rows[0]!.v);
});

test('unknown role is rejected', async () => {
  const target = await h.verifiedSession('odd@example.com');
  const res = await setRole(admin.cookie, target.userId, ['user', 'root']);
  expect(await res.json()).toMatchObject({ status: 400, code: 'auth.invalid_role' });
  expect((await h.db.user.findUniqueOrThrow({ where: { id: target.userId } })).role).toBe('user');
});

test('unneeded admin endpoints are disabled', async () => {
  const res = await h.call('/admin/impersonate-user', {
    body: { userId: admin.userId },
    cookie: admin.cookie,
  });
  expect(res.status).toBe(404);
});

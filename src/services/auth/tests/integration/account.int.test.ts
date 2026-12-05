import { afterAll, beforeAll, expect, test } from 'vitest';
import { asSuperuser, startAuth, type Harness } from './harness.js';

let h: Harness;
beforeAll(async () => {
  h = await startAuth('auth_test_account');
}, 60_000);
afterAll(() => h?.stop());

const remove = (cookie: string, body: Record<string, string> = {}) =>
  h.call('/delete-user', { body, cookie });

test('profile update publishes user.updated and validates its fields', async () => {
  const s = await h.verifiedSession('p@example.com');
  const update = (body: Record<string, unknown>) =>
    h.call('/update-user', { body, cookie: s.cookie });

  const invalid = { status: 400, code: 'auth.invalid_profile' };
  expect(await (await update({ dateOfBirth: '2030-01-01' })).json()).toMatchObject(invalid);
  expect(await (await update({ image: 'javascript:alert(1)' })).json()).toMatchObject(invalid);
  expect(
    (await update({ name: 'Bea', image: 'https://cdn.example/b.png', dateOfBirth: '2000-01-31' }))
      .status,
  ).toBe(200);
  expect(await h.events('auth.user.updated.v1')).toEqual([
    {
      subject: s.userId,
      data: { userId: s.userId, name: 'Bea', image: 'https://cdn.example/b.png' },
    },
  ]);
  const user = await h.db.user.findUniqueOrThrow({ where: { id: s.userId } });
  expect(user.dateOfBirth?.toISOString()).toBe('2000-01-31T00:00:00.000Z');
});

test('successive profile updates carry strictly increasing aggregate versions', async () => {
  const s = await h.verifiedSession('ver@example.com');
  for (const name of ['One', 'Two', 'Three']) {
    await h.call('/update-user', { body: { name }, cookie: s.cookie });
    await new Promise((r) => setTimeout(r, 5));
  }
  const rows = await h.db.$queryRawUnsafe<Array<{ v: number }>>(
    `select (envelope->>'aggregateVersion')::float8 as v from kit.outbox_event where type = 'auth.user.updated.v1' and subject = $1 order by created_at, id`,
    s.userId,
  );
  const versions = rows.map((r) => r.v);
  expect(versions).toHaveLength(3);
  expect(versions[1]).toBeGreaterThan(versions[0]!);
  expect(versions[2]).toBeGreaterThan(versions[1]!);
});

test('versions order registered <= updated < deleted for one user', async () => {
  const s = await h.verifiedSession('order@example.com');
  await h.call('/update-user', { body: { name: 'Ord' }, cookie: s.cookie });
  expect((await remove(s.cookie, { password: 'correct-horse-battery' })).status).toBe(200);
  const rows = await h.db.$queryRawUnsafe<Array<{ type: string; v: number }>>(
    `select type, (envelope->>'aggregateVersion')::float8 as v from kit.outbox_event where subject = $1 and type like 'auth.user.%'`,
    s.userId,
  );
  const v = (t: string) => Math.max(...rows.filter((r) => r.type === t).map((r) => r.v));
  expect(v('auth.user.updated.v1')).toBeGreaterThanOrEqual(v('auth.user.registered.v1'));
  expect(v('auth.user.deleted.v1')).toBeGreaterThan(v('auth.user.updated.v1'));
});

test('deleting the account publishes user.deleted', async () => {
  const s = await h.verifiedSession('del@example.com');
  const sessionId = (await h.db.session.findFirstOrThrow({ where: { userId: s.userId } })).id;

  expect(await (await remove(s.cookie)).json()).toMatchObject({
    status: 403,
    code: 'auth.reauthentication_required',
  });
  expect((await remove(s.cookie, { password: 'wrong-password' })).status).toBe(400);
  expect((await remove(s.cookie, { password: 'correct-horse-battery' })).status).toBe(200);

  expect(await h.db.user.count({ where: { id: s.userId } })).toBe(0);
  expect((await h.events('auth.user.deleted.v1')).map((e) => e.subject)).toContain(s.userId);
  expect((await h.events('auth.session.revoked.v1')).map((e) => e.subject)).toContain(sessionId);
});

test('a social-only user deletes with a fresh session', async () => {
  const s = await h.socialSession('fresh@example.com');
  expect((await remove(s.cookie)).status).toBe(200);
  expect(await h.db.user.count({ where: { id: s.userId } })).toBe(0);
  expect((await h.events('auth.user.deleted.v1')).map((e) => e.subject)).toContain(s.userId);
});

test('a social-only user with a stale session must sign in again', async () => {
  const s = await h.socialSession('stale@example.com', 10 * 60 * 1000);
  expect(await (await remove(s.cookie)).json()).toMatchObject({
    status: 403,
    code: 'auth.reauthentication_required',
  });
  expect(await h.db.user.count({ where: { id: s.userId } })).toBe(1);
});

test('a failed revocation enqueue keeps the account', async () => {
  const s = await h.verifiedSession('kept@example.com');
  await asSuperuser(
    h.dbName,
    `alter table kit.outbox_event add constraint test_reject check (type <> 'auth.session.revoked.v1') not valid`,
  );
  try {
    expect((await remove(s.cookie, { password: 'correct-horse-battery' })).status).toBe(500);
  } finally {
    await asSuperuser(h.dbName, 'alter table kit.outbox_event drop constraint test_reject');
  }
  expect(await h.db.user.count({ where: { id: s.userId } })).toBe(1);
  expect((await h.events('auth.user.deleted.v1')).map((e) => e.subject)).not.toContain(s.userId);
});

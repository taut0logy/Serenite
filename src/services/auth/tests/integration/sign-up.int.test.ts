import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { asSuperuser, startAuth, type Harness } from './harness.js';

let h: Harness;
beforeAll(async () => {
  h = await startAuth('auth_test_sign_up');
}, 60_000);
afterAll(() => h?.stop());

const userCount = (email: string) => h.db.user.count({ where: { email } });

test('sign-up enqueues registered and verify-email exactly once', async () => {
  expect((await h.signUp('u1@example.com')).status).toBe(202);
  expect((await h.outbox('u1@example.com')).map((r) => r.type)).toEqual([
    'auth.user.registered.v1',
    'auth.email.requested.v1',
  ]);
  const [created, ...more] = await h.events('auth.user.created.v1');
  expect(more).toEqual([]);
  expect(Object.keys(created!.data as object).sort()).toEqual(['createdAt', 'userId']);
});

test('a failed enqueue rolls back the user', async () => {
  await asSuperuser(
    h.dbName,
    `alter table kit.outbox_event add constraint test_reject check (type <> 'auth.user.registered.v1') not valid`,
  );
  try {
    expect((await h.signUp('u2@example.com')).status).toBeGreaterThanOrEqual(400);
  } finally {
    await asSuperuser(h.dbName, 'alter table kit.outbox_event drop constraint test_reject');
  }
  expect(await userCount('u2@example.com')).toBe(0);
});

test('a failed insert after the user leaves no registered event', async () => {
  await asSuperuser(
    h.dbName,
    `alter table account add constraint test_reject check (provider_id <> 'credential') not valid`,
  );
  try {
    expect((await h.signUp('u3@example.com')).status).toBeGreaterThanOrEqual(400);
  } finally {
    await asSuperuser(h.dbName, 'alter table account drop constraint test_reject');
  }
  expect(await userCount('u3@example.com')).toBe(0);
  expect(await h.outbox('u3@example.com')).toEqual([]);
});

test('reset link works once and expires after 1 h', async () => {
  const before = await h.verifiedSession('u4@example.com');
  const sessionId = (await h.db.session.findFirstOrThrow({ where: { userId: before.userId } })).id;
  const reset = async () => {
    expect(
      (
        await h.call('/request-password-reset', {
          body: { email: 'u4@example.com', redirectTo: '/reset' },
        })
      ).status,
    ).toBe(200);
    return (await h.lastUrl('u4@example.com', 'reset-password')).pathname.split('/').at(-1)!;
  };
  const use = (token: string) =>
    h.call('/reset-password', { body: { token, newPassword: 'another-long-password' } });

  const once = await reset();
  expect((await use(once)).status).toBe(200);
  expect((await h.getToken(before.cookie)).status).toBeGreaterThanOrEqual(400);
  expect(
    await h.db.$queryRawUnsafe(
      'select 1 from kit.outbox_event where type = $1 and subject = $2',
      'auth.session.revoked.v1',
      sessionId,
    ),
  ).toHaveLength(1);
  expect((await use(once)).status).toBe(400);

  const late = await reset();
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 61 * 60 * 1000 });
  try {
    expect((await use(late)).status).toBe(400);
  } finally {
    vi.useRealTimers();
  }
});

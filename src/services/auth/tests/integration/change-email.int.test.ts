import { afterAll, beforeAll, expect, test } from 'vitest';
import { startAuth, type Harness } from './harness.js';

let h: Harness;
beforeAll(async () => {
  h = await startAuth('auth_test_change_email');
}, 60_000);
afterAll(() => h?.stop());

const change = (cookie: string, newEmail: string) =>
  h.call('/change-email', { body: { newEmail }, cookie });

test('a stale session must sign in again before changing the email', async () => {
  const s = await h.socialSession('stale-mail@example.com', 11 * 60 * 1000);
  expect(await (await change(s.cookie, 'x@example.com')).json()).toMatchObject({
    status: 403,
    code: 'auth.reauthentication_required',
  });
});

test('the new address is verified first, then the old one gets a notice', async () => {
  const s = await h.verifiedSession('old@example.com');
  expect((await change(s.cookie, 'new@example.com')).status).toBe(200);
  expect((await h.db.user.findUniqueOrThrow({ where: { id: s.userId } })).email).toBe(
    'old@example.com',
  );
  const token = (await h.lastUrl('new@example.com', 'change-email-verify')).searchParams.get(
    'token',
  );
  expect((await h.call(`/verify-email?token=${token}`, { cookie: s.cookie })).status).toBe(200);

  const user = await h.db.user.findUniqueOrThrow({ where: { id: s.userId } });
  expect(user).toMatchObject({ email: 'new@example.com', emailVerified: true });
  const sent = (await h.events('auth.email.requested.v1')).map((e) => e.data);
  expect(sent).toContainEqual({
    template: 'email-changed-notice',
    to: 'old@example.com',
    name: 'Ana',
    newEmail: 'new@example.com',
  });
  expect((await h.events('auth.user.updated.v1')).at(-1)?.data).toMatchObject({
    userId: s.userId,
    email: 'new@example.com',
  });
});

test('an address already in use looks the same and sends nothing', async () => {
  await h.verifiedSession('taken@example.com');
  const s = await h.verifiedSession('mine@example.com');
  const res = await change(s.cookie, 'taken@example.com');
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ status: true });
  const rows = (await h.events('auth.email.requested.v1')).filter(
    (e) => e.data['template'] === 'change-email-verify' && e.data['to'] === 'taken@example.com',
  );
  expect(rows).toHaveLength(0);
});

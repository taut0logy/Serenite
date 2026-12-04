import { afterAll, beforeAll, expect, test } from 'vitest';
import { startAuth, type Harness } from './harness.js';

let h: Harness;
beforeAll(async () => {
  h = await startAuth('auth_test_tokens');
}, 60_000);
afterAll(() => h?.stop());

test('unverified user gets no token; verified user gets one the kit accepts', async () => {
  await h.signUp('t1@example.com');
  const unverified = await h.signIn('t1@example.com');
  expect(unverified.status).toBe(403);
  expect([401, 403]).toContain((await h.getToken()).status);

  const verified = await h.verifiedSession('t2@example.com');
  const res = await h.getToken(verified.cookie);
  expect(res.status).toBe(200);
  const { token } = (await res.json()) as { token: string };
  expect(await h.verifier(token)).toMatchObject({ userId: verified.userId, roles: ['user'] });
});

test('a session whose email became unverified gets no token', async () => {
  const s = await h.verifiedSession('t3@example.com');
  await h.db.user.update({ where: { id: s.userId }, data: { emailVerified: false } });
  expect((await h.getToken(s.cookie)).status).toBe(403);
});

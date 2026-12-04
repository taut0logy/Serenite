import { afterAll, beforeAll, expect, test } from 'vitest';
import { nextIp, startAuth, type Harness } from './harness.js';

let h: Harness;
beforeAll(async () => {
  h = await startAuth('auth_test_errors');
}, 60_000);
afterAll(() => h?.stop());

test('better auth errors become problem+json with auth codes', async () => {
  const res = await h.signIn('nobody@example.com', 'wrong-password');
  expect(res.status).toBe(401);
  expect(res.headers.get('content-type')).toContain('application/problem+json');
  expect(await res.json()).toMatchObject({ status: 401, code: 'auth.invalid_email_or_password' });
});

test('sign-in rate limit returns 429 problem after 5 attempts', async () => {
  const ip = nextIp();
  for (let i = 0; i < 5; i++) {
    expect((await h.signIn('e1@example.com', 'wrong-password', ip)).status).toBe(401);
  }
  expect(await (await h.signIn('e1@example.com', 'wrong-password', ip)).json()).toMatchObject({
    status: 429,
    code: 'auth.too_many_requests',
  });
});

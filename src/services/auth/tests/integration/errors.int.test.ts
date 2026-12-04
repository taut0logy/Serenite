import { afterAll, beforeAll, expect, test } from 'vitest';
import { nextIp, ORIGIN, startAuth, type Harness } from './harness.js';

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

test('form-encoded bodies reach Better Auth untouched', async () => {
  const res = await fetch(`${h.base}/v1/auth/sign-in/email`, {
    method: 'POST',
    headers: {
      origin: ORIGIN,
      'x-forwarded-for': nextIp(),
      'content-type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ email: 'nobody@example.com', password: 'wrong-password' }),
  });
  expect(await res.json()).toMatchObject({ status: 401, code: 'auth.invalid_email_or_password' });
});

test('a JSON post without a body is forwarded', async () => {
  const s = await h.verifiedSession('empty@example.com');
  const res = await fetch(`${h.base}/v1/auth/sign-out`, {
    method: 'POST',
    headers: { origin: ORIGIN, 'content-type': 'application/json', cookie: s.cookie },
  });
  expect(res.status).toBe(200);
  expect(await h.db.session.count({ where: { userId: s.userId } })).toBe(0);
});

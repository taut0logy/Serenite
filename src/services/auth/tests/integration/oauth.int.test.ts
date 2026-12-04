import { afterAll, beforeAll, expect, test } from 'vitest';
import { ORIGIN, startAuth, type Harness } from './harness.js';

let h: Harness;
beforeAll(async () => {
  h = await startAuth('auth_test_oauth', {
    GOOGLE_CLIENT_ID: 'google-id',
    GOOGLE_CLIENT_SECRET: 'google-secret',
    GITHUB_CLIENT_ID: 'github-id-without-secret',
  });
}, 60_000);
afterAll(() => h?.stop());

test('only providers with an id and secret offer a sign-in redirect', async () => {
  const social = (provider: string) =>
    h.call('/sign-in/social', { body: { provider, callbackURL: '/' } });

  const res = await social('google');
  const url = new URL(((await res.json()) as { url: string }).url);
  expect(url.origin).toBe('https://accounts.google.com');
  expect(url.searchParams.get('redirect_uri')).toBe(`${ORIGIN}/v1/auth/callback/google`);
  expect((await social('github')).status).toBe(404);
});

import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { startAuth, totp, type Harness } from './harness.js';

let h: Harness;
const realFetch = globalThis.fetch;
const github = { id: '', email: '' };

beforeAll(async () => {
  h = await startAuth('auth_test_social_2fa', {
    GITHUB_CLIENT_ID: 'github-id',
    GITHUB_CLIENT_SECRET: 'github-secret',
  });
  // Stands in for GitHub only; every other request goes out as usual.
  vi.stubGlobal('fetch', (input: string | URL | Request, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url.startsWith('https://github.com/login/oauth/access_token')) {
      return Promise.resolve(Response.json({ access_token: 'gh', token_type: 'bearer' }));
    }
    if (url === 'https://api.github.com/user') {
      return Promise.resolve(Response.json({ id: github.id, name: 'Gh', email: github.email }));
    }
    if (url === 'https://api.github.com/user/emails') {
      return Promise.resolve(
        Response.json([{ email: github.email, primary: true, verified: true }]),
      );
    }
    return realFetch(input, init);
  });
}, 60_000);
afterAll(async () => {
  vi.unstubAllGlobals();
  await h?.stop();
});

async function githubCallback(next: string): Promise<Response> {
  const start = await h.call('/sign-in/social', {
    body: { provider: 'github', callbackURL: next },
  });
  const state = new URL(((await start.json()) as { url: string }).url).searchParams.get('state')!;
  return h.call(`/callback/github?code=c&state=${state}`, { cookie: h.cookieOf(start) });
}

test('a social-only account turns on 2FA and every GitHub sign-in is then challenged', async () => {
  github.email = 'gh2fa@example.com';
  const s = await h.socialSession(github.email);
  github.id = s.userId;
  const other = h.cookieOf(await githubCallback('/groups'));
  expect((await h.getToken(other)).status).toBe(200);

  const enabled = await h.call('/two-factor/enable', { body: {}, cookie: s.cookie });
  const { totpURI } = (await enabled.json()) as { totpURI: string };
  const on = await h.call('/two-factor/verify-totp', {
    body: { code: totp(totpURI) },
    cookie: s.cookie,
  });
  expect(on.status).toBe(200);
  expect((await h.getToken(h.cookieOf(on))).status).toBe(200);
  expect((await h.getToken(other)).status).toBe(401);

  const challenged = await githubCallback('/bn/groups');
  expect(challenged.status).toBe(302);
  expect(challenged.headers.get('location')).toBe('/two-factor?next=%2Fbn%2Fgroups');
  const challenge = h.cookieOf(challenged);
  expect(challenge).toContain('two_factor');
  expect((await h.getToken(challenge)).status).toBe(401);

  const verified = await h.call('/two-factor/verify-totp', {
    body: { code: totp(totpURI) },
    cookie: challenge,
  });
  expect((await h.getToken(h.cookieOf(verified))).status).toBe(200);
});

test('a social-only account needs a recent sign-in to change 2FA', async () => {
  const stale = await h.socialSession('stale2fa@example.com', 10 * 60 * 1000);
  const res = await h.call('/two-factor/enable', { body: {}, cookie: stale.cookie });
  expect(res.status).toBe(403);
  expect(await res.json()).toMatchObject({ code: 'auth.reauthentication_required' });
});

test('turning 2FA off forgets trusted devices', async () => {
  github.email = 'trusted2fa@example.com';
  const s = await h.socialSession(github.email);
  github.id = s.userId;
  const { totpURI } = (await (
    await h.call('/two-factor/enable', { body: {}, cookie: s.cookie })
  ).json()) as { totpURI: string };
  await h.call('/two-factor/verify-totp', { body: { code: totp(totpURI) }, cookie: s.cookie });
  const signedIn = await h.call('/two-factor/verify-totp', {
    body: { code: totp(totpURI), trustDevice: true },
    cookie: h.cookieOf(await githubCallback('/groups')),
  });
  expect(await h.trustedDevices(s.userId)).toBe(1);
  const off = await h.call('/two-factor/disable', { body: {}, cookie: h.cookieOf(signedIn) });
  expect(off.status).toBe(200);
  expect(await h.trustedDevices(s.userId)).toBe(0);
});

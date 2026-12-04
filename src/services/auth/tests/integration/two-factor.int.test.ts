import { afterAll, beforeAll, expect, test } from 'vitest';
import { startAuth, totp, type Harness } from './harness.js';

let h: Harness;
beforeAll(async () => {
  h = await startAuth('auth_test_two_factor');
}, 60_000);
afterAll(() => h?.stop());

test('2FA: password alone no longer signs in, TOTP completes it', async () => {
  const s = await h.verifiedSession('tf@example.com');
  const enabled = await h.call('/two-factor/enable', {
    body: { password: 'correct-horse-battery' },
    cookie: s.cookie,
  });
  const { totpURI, backupCodes } = (await enabled.json()) as {
    totpURI: string;
    backupCodes: string[];
  };
  expect(new URL(totpURI).searchParams.get('issuer')).toBe('Serenite');
  expect(backupCodes).toHaveLength(10);
  expect(
    (await h.call('/two-factor/verify-totp', { body: { code: totp(totpURI) }, cookie: s.cookie }))
      .status,
  ).toBe(200);

  const pending = await h.signIn('tf@example.com');
  expect(await pending.json()).toMatchObject({ twoFactorRedirect: true });
  const challenge = h.cookieOf(pending);
  expect((await h.getToken(challenge)).status).toBe(401);

  const verified = await h.call('/two-factor/verify-totp', {
    body: { code: totp(totpURI), trustDevice: true },
    cookie: challenge,
  });
  expect(verified.status).toBe(200);
  expect(verified.headers.getSetCookie().find((c) => c.includes('trust_device'))).toContain(
    'Max-Age=2592000',
  );
  expect((await h.getToken(h.cookieOf(verified))).status).toBe(200);
});

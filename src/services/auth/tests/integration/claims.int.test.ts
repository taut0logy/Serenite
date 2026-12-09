import { afterAll, beforeAll, expect, test } from 'vitest';
import { startAuth, totp, type Harness } from './harness.js';

let h: Harness;
beforeAll(async () => {
  h = await startAuth('auth_test_claims');
}, 60_000);
afterAll(() => h?.stop());

async function withTotp(email: string) {
  const s = await h.verifiedSession(email);
  const enabled = await h.call('/two-factor/enable', {
    body: { password: 'correct-horse-battery' },
    cookie: s.cookie,
  });
  const { totpURI, backupCodes } = (await enabled.json()) as {
    totpURI: string;
    backupCodes: string[];
  };
  const enrolled = await h.call('/two-factor/verify-totp', {
    body: { code: totp(totpURI) },
    cookie: s.cookie,
  });
  return { ...s, totpURI, backupCodes, enrolledCookie: h.cookieOf(enrolled) };
}

async function signInWithTotp(email: string, uri: string, cookie?: string) {
  const pending = await h.call('/sign-in/email', {
    body: { email, password: 'correct-horse-battery' },
    ...(cookie && { cookie }),
  });
  const body = (await pending.clone().json()) as { twoFactorRedirect?: boolean };
  if (!body.twoFactorRedirect) return { pending, verified: undefined };
  const verified = await h.call('/two-factor/verify-totp', {
    body: { code: totp(uri), trustDevice: true },
    cookie: `${h.cookieOf(pending)}${cookie ? `; ${cookie}` : ''}`,
  });
  return { pending, verified };
}

test('password session: pwd only, auth_time is the session start and survives refresh', async () => {
  const s = await h.verifiedSession('claims-pwd@example.com');
  const created = (await h.db.session.findFirstOrThrow({ where: { userId: s.userId } })).createdAt;
  const first = await h.verifier(await h.accessToken(s.cookie));
  expect(first.amr).toEqual(['pwd']);
  expect(first.authTime).toBe(Math.floor(created.getTime() / 1000));
  await new Promise((r) => setTimeout(r, 1100));
  expect((await h.verifier(await h.accessToken(s.cookie))).authTime).toBe(first.authTime);
});

test('a session created through TOTP verification carries otp', async () => {
  const email = 'claims-otp@example.com';
  const u = await withTotp(email);
  const { verified } = await signInWithTotp(email, u.totpURI);
  const principal = await h.verifier(await h.accessToken(h.cookieOf(verified!)));
  expect(principal.amr).toEqual(['pwd', 'otp']);
});

test('enrolling TOTP does not mint otp, signing in again with the code does', async () => {
  const email = 'claims-enroll@example.com';
  const u = await withTotp(email);
  expect((await h.verifier(await h.accessToken(u.enrolledCookie))).amr).toEqual(['pwd']);
  const { verified } = await signInWithTotp(email, u.totpURI);
  expect((await h.verifier(await h.accessToken(h.cookieOf(verified!)))).amr).toContain('otp');
});

test('a backup code sign-in carries otp, and disabling 2FA drops it', async () => {
  const email = 'claims-backup@example.com';
  const u = await withTotp(email);
  const pending = await h.signIn(email);
  const res = await h.call('/two-factor/verify-backup-code', {
    body: { code: u.backupCodes[0] },
    cookie: h.cookieOf(pending),
  });
  const cookie = h.cookieOf(res);
  expect((await h.verifier(await h.accessToken(cookie))).amr).toEqual(['pwd', 'otp']);
  const off = await h.call('/two-factor/disable', {
    body: { password: 'correct-horse-battery' },
    cookie,
  });
  expect((await h.verifier(await h.accessToken(h.cookieOf(off)))).amr).toEqual(['pwd']);
});

test('an admin is challenged even with a trusted device, a member is not', async () => {
  const member = 'claims-member@example.com';
  const m = await withTotp(member);
  const first = await signInWithTotp(member, m.totpURI);
  const trust = h
    .cookieOf(first.verified!)
    .split('; ')
    .find((c) => c.includes('trust_device'))!;
  const again = await signInWithTotp(member, m.totpURI, trust);
  expect(again.verified).toBeUndefined();

  const email = 'claims-admin@example.com';
  const a = await withTotp(email);
  await h.db.user.update({ where: { id: a.userId }, data: { role: 'admin' } });
  const trusted = await signInWithTotp(email, a.totpURI);
  const adminTrust = h
    .cookieOf(trusted.verified!)
    .split('; ')
    .find((c) => c.includes('trust_device'))!;
  const next = await signInWithTotp(email, a.totpURI, adminTrust);
  expect(await next.pending.json()).toMatchObject({ twoFactorRedirect: true });
  const principal = await h.verifier(await h.accessToken(h.cookieOf(next.verified!)));
  expect(principal.amr).toEqual(['pwd', 'otp']);
});

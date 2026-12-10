import { expect, test } from '@playwright/test';
import { resetRateLimits, revokeSessions } from './support/db';
import {
  createUser,
  enableTwoFactor,
  fillSignUp,
  newEmail,
  registerAndSignIn,
  signIn,
  signOut,
  signUp,
  submitSignIn,
} from './support/flows';
import { mailCount, mailedLink, resetLink } from './support/mail';
import { totp } from './support/totp';

const PRIVATE_PATH = '/account/security';
const PRIVATE = /\/account\/security$/;

test.describe('A1 A2 A9 A15: guarded URLs and next', () => {
  let email: string;
  test.beforeAll(async ({ browser, baseURL }) => {
    email = await createUser(browser, baseURL, 'a1');
  });

  for (const target of [
    '/account/security?tab=2fa',
    '/account/security?next=%2Fdiary',
    '/bn/account/security?tab=2fa',
  ]) {
    test(`A1 ${target} returns to the exact URL after sign-in`, async ({ page }) => {
      await page.goto(target);
      await expect(page).toHaveURL(/sign-in\?next=/);
      await submitSignIn(page, email);
      await expect(page).toHaveURL(target);
    });
  }

  test('A2 stale cookie with a revoked session redirects without showing content', async ({
    page,
  }) => {
    const target = '/account/security?tab=2fa';
    await signIn(page, email, target);
    await expect(page).toHaveURL(target);
    revokeSessions(email);
    await page.goto(target);
    await expect(page).toHaveURL(/sign-in\?next=%2Faccount%2Fsecurity%3Ftab%3D2fa/);
    await expect(page.getByRole('heading', { name: 'Your account' })).toHaveCount(0);
    await submitSignIn(page, email);
    await expect(page).toHaveURL(target);
  });

  for (const next of ['//evil.com', '/en//evil.com', '/bn/\\evil.com']) {
    test(`A15 hostile next ${next} lands on /account`, async ({ page }) => {
      await signIn(page, email, next);
      await expect(page).toHaveURL(/\/account\/profile$/);
      expect(new URL(page.url()).hostname).toBe('127.0.0.1');
    });
  }

  test('A9 a signed-in user opening sign-in is redirected', async ({ page }) => {
    await signIn(page, email, '/account');
    await expect(page).toHaveURL(/\/account\/profile$/);
    await page.goto('/sign-in?next=%2Faccount%2Fsecurity%3Ftab%3D2fa');
    await expect(page).toHaveURL('/account/security?tab=2fa');
    await page.goto('/sign-up');
    await expect(page).toHaveURL(/\/account\/profile$/);
  });

  test('A13 A16 sign-out clears protected access, back shows no protected content', async ({
    page,
  }) => {
    await signIn(page, email, '/account');
    await expect(page.getByRole('heading', { name: 'Your account' })).toBeVisible();
    await signOut(page);
    await expect(page).toHaveURL(/\/$/);
    await page.goBack();
    await expect(page.getByRole('heading', { name: 'Your account' })).toHaveCount(0);
    await page.goto('/account');
    await expect(page).toHaveURL(/sign-in\?next=%2Faccount/);
  });
});

test('A4 sign-in with 2FA returns to next through the two-factor step', async ({ page }) => {
  const email = await registerAndSignIn(page, 'a4');
  const { secret, codes } = await enableTwoFactor(page);
  await signOut(page);
  await signIn(page, email, '/account/security?tab=2fa');
  await expect(page).toHaveURL(/two-factor\?next=/);
  await expect(page.getByRole('link', { name: 'Back to sign in' })).toBeVisible();
  await page.locator('input[name=code]').fill('000000');
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(page.getByText('That code is not right')).toBeVisible();
  await page.locator('input[name=code]').fill(totp(secret));
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(page).toHaveURL('/account/security?tab=2fa');

  await signOut(page);
  await signIn(page, email);
  await page.getByRole('button', { name: 'Use a backup code instead' }).click();
  await page.locator('input[name=code]').fill(codes[0] ?? '');
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(page).toHaveURL(/\/account\/profile$/);
});

test('A5 A7 sign-up, verify, sign-in; duplicate sign-up shows the same confirmation', async ({
  page,
}) => {
  const email = newEmail('a7');
  await signUp(page, email, PRIVATE_PATH);
  await expect.poll(() => mailCount(email, /verify/i)).toBe(1);
  await mailedLink(email, /verify/i, /https?:\/\/[^\s"<>]*verify-email[^\s"<>]*/).then((l) =>
    page.goto(l),
  );
  await expect(page.getByRole('heading', { name: 'Email verified' })).toBeVisible();
  await page.getByRole('main').getByRole('link', { name: 'Sign in' }).click();
  await submitSignIn(page, email);
  await expect(page).toHaveURL(PRIVATE);
  await signOut(page);

  await signUp(page, email);
  await expect(page.getByText('we have sent a link to confirm it')).toBeVisible();
  await expect.poll(() => mailCount(email, /already have/i)).toBe(1);
  expect(await mailCount(email, /verify/i)).toBe(1);
});

test('A5 unverified sign-in offers a new verification link', async ({ page }) => {
  const email = newEmail('a5');
  await signUp(page, email);
  await signIn(page, email);
  await expect(page.getByText('Please verify your email address first')).toBeVisible();
  await page.getByRole('button', { name: 'Send a new verification email' }).click();
  await expect(page.getByText('a new link is on its way')).toBeVisible();
  await expect.poll(() => mailCount(email, /verify/i)).toBe(2);
});

test('A6 forgot password: reset once, reused link refused, sign-in with the new password', async ({
  page,
  browser,
  baseURL,
}) => {
  const email = await createUser(browser, baseURL, 'a6');
  await page.goto(PRIVATE_PATH);
  await page.getByRole('link', { name: 'Forgot your password?' }).click();
  await expect(page).toHaveURL(/forgot-password\?next=%2Faccount%2Fsecurity/);
  await page.locator('input[name=email]').fill(email);
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.getByText('a reset link is on its way')).toBeVisible();
  const link = await resetLink(email);

  const fresh = 'Another-long-passphrase-7';
  await page.goto(link);
  await expect(page).toHaveURL(/reset-password\?next=%2Faccount%2Fsecurity$/);
  await page.locator('input[name=password]').fill(fresh);
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page).toHaveURL(/sign-in\?reset=1&next=%2Faccount%2Fsecurity/);
  await expect(page.getByText('Your password was changed')).toBeVisible();
  await submitSignIn(page, email, fresh);
  await expect(page).toHaveURL(PRIVATE);
  await signOut(page);

  await page.goto(link);
  await expect(page.getByRole('heading', { name: 'This link no longer works' })).toBeVisible();

  await page.goto('/sign-in');
  await submitSignIn(page, email, fresh);
  await expect(page).toHaveURL(/\/account\/profile$/);
});

test('A11 the sixth wrong sign-in shows the too-many-attempts message and recovers', async ({
  page,
}) => {
  resetRateLimits();
  await page.goto('/sign-in');
  const form = page.locator('form');
  for (let i = 0; i < 6; i++) {
    await form.locator('input[name=email]').fill('nobody@example.com');
    await form.locator('input[name=password]').fill('wrong-password-123');
    await form.locator('button[type=submit]').click();
    await expect(form.locator('button[type=submit]')).toBeEnabled();
  }
  await expect(page.locator('[data-slot=alert]')).toContainText('Too many attempts');
  await expect(form.locator('button[type=submit]')).toBeEnabled();
  resetRateLimits();
});

test('A10 a tampered verify link shows the new-link form', async ({ page }) => {
  await page.goto('/verify-email?error=INVALID_TOKEN');
  await expect(page.getByRole('heading', { name: 'This link no longer works' })).toBeVisible();
  await expect(page.locator('input[name=email]')).toBeVisible();
});

test('A3 a service rejecting the bearer under a valid cookie ends the session without a loop', async ({
  page,
}) => {
  const email = await registerAndSignIn(page, 'a3loop');
  let navigations = 0;
  page.on('framenavigated', (frame) => frame === page.mainFrame() && navigations++);
  await page.route('**/v1/auth/keys*', (route) =>
    route.fulfill({ status: 401, json: { code: 'auth.invalid_token' } }),
  );
  await page.goto(PRIVATE_PATH);
  await expect(page).toHaveURL(/sign-in\?next=%2Faccount%2Fsecurity&expired=1/);
  await expect(page.getByText('Your session has ended.')).toBeVisible();
  await expect(page.locator('input[name=email]')).toBeVisible();
  await page.waitForTimeout(2_000);
  await expect(page).toHaveURL(/expired=1/);
  expect(navigations).toBeLessThan(6);
  await page.unroute('**/v1/auth/keys*');
  await submitSignIn(page, email);
  await expect(page).toHaveURL(PRIVATE);
});

test('A8 provider errors return to sign-in with a message and next intact; no providers, no buttons', async ({
  page,
}) => {
  await page.goto(`/sign-in?error=account_not_linked&next=${encodeURIComponent(PRIVATE_PATH)}`);
  await expect(page.getByText('An account with this email already exists')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Create an account' })).toHaveAttribute(
    'href',
    /sign-up\?next=%2Faccount%2Fsecurity/,
  );
  await expect(page.getByRole('button', { name: /^Continue with/ })).toHaveCount(0);
  await page.goto('/sign-in?error=access_denied');
  await expect(page.getByText('Sign-in was cancelled')).toBeVisible();
});

test('A3 a session that dies mid-use sends the user to sign-in and back', async ({ page }) => {
  const email = await registerAndSignIn(page, 'a3');
  await page.locator('input[name=name]').fill('Changed');
  revokeSessions(email);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page).toHaveURL(/sign-in\?next=%2Faccount%2Fprofile&expired=1/);
  await expect(page.getByText('Your session has ended.')).toBeVisible();
  await submitSignIn(page, email);
  await expect(page).toHaveURL(/\/account\/profile$/);
});

test.describe('A12 server and network failures stay recoverable', () => {
  test('sign-in shows a retryable message for a 5xx and for a dropped connection', async ({
    page,
  }) => {
    await page.route('**/v1/auth/sign-in/email', (route) =>
      route.fulfill({ status: 503, contentType: 'application/problem+json', body: '{}' }),
    );
    await page.goto('/sign-in');
    await page.locator('input[name=email]').fill('nobody@example.com');
    await page.locator('input[name=password]').fill('wrong-password-123');
    const submit = page.locator('form button[type=submit]');
    await submit.click();
    await expect(page.getByText('We could not complete that right now')).toBeVisible();
    await expect(submit).toBeEnabled();

    await page.unroute('**/v1/auth/sign-in/email');
    await page.route('**/v1/auth/sign-in/email', (route) => route.abort());
    await submit.click();
    await expect(page.getByText('Could not reach the server')).toBeVisible();
    await expect(submit).toBeEnabled();
  });

  test('sign-up shows a retryable message for a 5xx and keeps the form', async ({ page }) => {
    await fillSignUp(page, newEmail('a12'));
    await page.route('**/v1/auth/sign-up/email', (route) =>
      route.fulfill({ status: 503, contentType: 'application/problem+json', body: '{}' }),
    );
    const submit = page.getByRole('button', { name: 'Create account' });
    await submit.click();
    await expect(page.getByText('We could not complete that right now')).toBeVisible();
    await expect(submit).toBeEnabled();
  });
});

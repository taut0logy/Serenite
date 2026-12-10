import { expect, test } from '@playwright/test';
import { mailCount, mailedLink } from './support/mail';
import { createUser, newEmail, registerAndSignIn, section } from './support/flows';
import { enter } from './support/group-admin';

test('AS1 the three settings pages and the old account address', async ({ page }) => {
  await registerAndSignIn(page, 'as1');
  await expect(page).toHaveURL(/\/account\/profile$/);
  const tabs = page.getByRole('navigation', { name: 'Account sections' });
  await expect(page.getByRole('heading', { name: 'Email address' })).toBeVisible();

  await tabs.getByRole('link', { name: 'Security' }).click();
  await expect(page).toHaveURL(/\/account\/security$/);
  await expect(section(page, 'Active sessions')).toBeVisible();

  await tabs.getByRole('link', { name: 'Preferences' }).click();
  await expect(page).toHaveURL(/\/account\/preferences$/);
  await expect(page.getByRole('heading', { name: 'Language', exact: true })).toBeVisible();

  await page.goto('/account');
  await expect(page).toHaveURL(/\/account\/profile$/);
});

test('AS2 changing the email needs the mailed link and tells the old address', async ({ page }) => {
  const oldEmail = await registerAndSignIn(page, 'as2');
  const next = newEmail('as2n');
  await page.locator('input[name=email]').fill(next);
  await page.getByRole('button', { name: 'Send confirmation link' }).click();
  await expect(page.getByText(/we sent a confirmation link/)).toBeVisible();
  await expect(page.getByText(oldEmail).first()).toBeVisible();

  const link = await mailedLink(
    next,
    /Confirm your new email/,
    /https?:\/\/[^\s"<>]*verify-email[^\s"<>]*/,
  );
  await page.goto(link);
  await expect(page).toHaveURL(/\/account\/profile\?email=changed/);
  await expect(page.getByText(next).first()).toBeVisible();
  await expect.poll(() => mailCount(oldEmail, /email was changed/i)).toBeGreaterThan(0);
});

test('AS3 signing out other devices ends their sessions', async ({ browser, baseURL }) => {
  const email = await createUser(browser, baseURL, 'as3');
  const here = await enter(browser, baseURL, email, '/account/security');
  const other = await enter(browser, baseURL, email, '/account/security');
  await here.reload();
  const card = section(here, 'Active sessions');
  await expect(card.getByRole('button', { name: 'Sign out', exact: true })).toBeVisible();
  await card.getByRole('button', { name: 'Sign out other devices' }).click();
  await expect(here.getByText('Other devices signed out')).toBeVisible();
  await other.goto('/account/security');
  await expect(other).toHaveURL(/sign-in/);
  await expect(card.getByRole('button', { name: 'Sign out', exact: true })).toHaveCount(0);
  await here.context().close();
  await other.context().close();
});

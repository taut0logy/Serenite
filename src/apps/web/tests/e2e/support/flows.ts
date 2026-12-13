import { randomUUID } from 'node:crypto';
import { expect, type Browser, type Locator, type Page } from '@playwright/test';
import { resetRateLimits } from './db';
import { verifyLink } from './mail';
import { totp } from './totp';

export const PASSWORD = 'correct-horse-battery-1';
export const PASSPHRASE = 'my vault passphrase 1';

export const newEmail = (tag: string) => `${tag}-${randomUUID().slice(0, 8)}@example.com`;

export const section = (page: Page, title: string): Locator =>
  page
    .getByRole('heading', { name: title, exact: true })
    .locator('xpath=ancestor::*[@data-slot="card"][1]');

export async function fillSignUp(page: Page, email: string, password = PASSWORD, next?: string) {
  await page.goto(next ? `/sign-up?next=${encodeURIComponent(next)}` : '/sign-up');
  await page.waitForFunction(() => customElements.get('altcha-widget'));
  await page.locator('input[name=name]').fill('E2E Tester');
  await page.locator('input[name=email]').fill(email);
  await page.locator('input[name=password]').fill(password);
  // the widget solves on focus; refocus in case it was not listening yet
  await expect(async () => {
    await page.locator('input[name=name]').focus();
    await expect(page.locator('[data-state=verified]')).toBeVisible({ timeout: 4_000 });
  }).toPass({ timeout: 40_000 });
}

export async function signUp(page: Page, email: string, next?: string) {
  resetRateLimits();
  await fillSignUp(page, email, PASSWORD, next);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText(`If we can use ${email}`)).toBeVisible();
}

export async function signUpAndVerify(page: Page, email: string) {
  await signUp(page, email);
  await page.goto(await verifyLink(email));
  await expect(page).toHaveURL(/verify-email\?verified=1/);
}

export async function submitSignIn(page: Page, email: string, password = PASSWORD) {
  resetRateLimits();
  await page.locator('input[name=email]').fill(email);
  await page.locator('input[name=password]').fill(password);
  await page.locator('form button[type=submit]').click();
}

export async function signIn(page: Page, email: string, next?: string, password = PASSWORD) {
  await page.goto(next ? `/sign-in?next=${encodeURIComponent(next)}` : '/sign-in');
  await submitSignIn(page, email, password);
}

export async function createUser(browser: Browser, baseURL: string | undefined, tag: string) {
  const context = await browser.newContext({ ...(baseURL && { baseURL }) });
  const email = newEmail(tag);
  await signUpAndVerify(await context.newPage(), email);
  await context.close();
  return email;
}

export async function registerAndSignIn(page: Page, tag: string, next = '/account/profile') {
  const email = newEmail(tag);
  await signUpAndVerify(page, email);
  await signIn(page, email, next);
  await page.waitForURL((url) => url.pathname + url.search === next);
  return email;
}

export async function signOut(page: Page) {
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('link', { name: 'Sign in' }).first()).toBeVisible();
}

export async function enableTwoFactor(page: Page, password = PASSWORD) {
  await page.goto('/account/security');
  const card = section(page, 'Two-factor authentication');
  await card.getByRole('button', { name: 'Turn on' }).click();
  await card.locator('input[name=password]').fill(password);
  await card.getByRole('button', { name: 'Turn on' }).click();
  const secret = (await card.locator('code').textContent()) ?? '';
  await card.locator('input[name=code]').fill(totp(secret));
  await card.getByRole('button', { name: 'Verify and turn on' }).click();
  await expect(card.getByRole('heading', { name: 'Your backup codes' })).toBeVisible();
  const codes = await card.locator('ul.font-mono li').allTextContents();
  await card.getByRole('button', { name: 'I have saved them' }).click();
  await expect(card.getByText('Two-factor authentication is on.')).toBeVisible();
  return { secret, codes };
}

import { expect, test, type Page } from '@playwright/test';
import { createUser, registerAndSignIn, signIn } from './support/flows';
import { VAULT_PATH, chooseMode, expectMode } from './support/vault';

const PUBLIC_PATHS = [
  '/',
  '/sign-in',
  '/sign-up',
  '/forgot-password',
  '/reset-password?token=abc',
  '/reset-password?error=INVALID_TOKEN',
  '/verify-email',
  '/verify-email?verified=1',
  '/verify-email?error=INVALID_TOKEN',
];
const SIGNED_IN_PATHS = ['/account', '/account/private-entries', '/groups', '/groups/mine'];

const overflows = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth > 320);

test.use({ viewport: { width: 320, height: 640 } });

for (const locale of ['', '/bn']) {
  test(`no horizontal scroll at 320 px on every screen (${locale || 'en'})`, async ({
    page,
    browser,
    baseURL,
  }, info) => {
    test.skip(info.project.name !== 'mobile', 'the width is fixed, one project is enough');
    const email = await createUser(browser, baseURL, 'layout');
    for (const path of PUBLIC_PATHS) {
      await page.goto(locale + path);
      await expect(page.locator('main')).toBeVisible();
      expect(await overflows(page), `${locale}${path}`).toBe(false);
    }
    await signIn(page, email);
    await expect(page).toHaveURL(/account$/);
    for (const path of SIGNED_IN_PATHS) {
      await page.goto(locale + path);
      await expect(page.locator('main')).toBeVisible();
      expect(await overflows(page), `${locale}${path}`).toBe(false);
    }
  });
}

test('diary editor and mood map: no horizontal scroll at 320 px in Bangla (layout)', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'mobile', 'the width is fixed, one project is enough');
  await registerAndSignIn(page, 'dlayout');
  await page.goto(VAULT_PATH);
  await chooseMode(page, 'Keep it simple');
  await expectMode(page, 'Keep it simple');
  await page.goto('/diary');
  await page.getByLabel('Write here').fill('I am sad about work today. I could not sleep.');
  await page.getByRole('button', { name: 'Low', exact: true }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Summary', { exact: true })).toBeVisible();

  await page.goto('/bn/diary');
  await expect(page.locator('textarea').first()).toBeVisible();
  await expect(page.locator('article')).toBeVisible();
  expect(await overflows(page), '/bn/diary').toBe(false);

  await page.goto('/bn/diary/map');
  await expect(page.locator('[data-source="user"]').first()).toBeVisible();
  expect(await overflows(page), '/bn/diary/map').toBe(false);
});

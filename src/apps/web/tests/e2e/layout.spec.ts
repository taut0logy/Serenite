import { expect, test, type Page } from '@playwright/test';
import { createUser, signIn } from './support/flows';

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

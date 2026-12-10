import { expect, test, type Page } from '@playwright/test';
import { LEVEL2, ensureRules, openCompanion } from './support/companion';
import { createUser, registerAndSignIn, signIn } from './support/flows';
import { newAdmin } from './support/group-admin';
import { VAULT_PATH, chooseMode, expectMode } from './support/vault';

const PUBLIC_PATHS = [
  '/',
  '/help',
  '/credits',
  '/sign-in',
  '/sign-up',
  '/forgot-password',
  '/reset-password?token=abc',
  '/reset-password?error=INVALID_TOKEN',
  '/verify-email',
  '/verify-email?verified=1',
  '/verify-email?error=INVALID_TOKEN',
];
const SIGNED_IN_PATHS = [
  '/account/profile',
  '/account/security',
  '/account/preferences',
  '/groups',
  '/groups/mine',
];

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
    await expect(page).toHaveURL(/\/home$/);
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

test('companion, contacts, settings and risk phrases: no horizontal scroll at 320 px in Bangla (layout)', async ({
  page,
  browser,
  baseURL,
}, info) => {
  test.skip(info.project.name !== 'mobile', 'the width is fixed, one project is enough');
  await ensureRules(browser, baseURL);
  await openCompanion(page, 'clayout');

  await page.goto('/bn/companion');
  await expect(page.locator('#companion-input')).toBeVisible();
  expect(await overflows(page), '/bn/companion').toBe(false);
  await page.locator('#companion-input').fill(`${LEVEL2} আমার মন খুব খারাপ ${'x'.repeat(60)}`);
  await page.locator('#companion-input').press('Control+Enter');
  await expect(page.locator('section[role=alert]')).toBeVisible();
  await expect(page.locator('[role=log] p').nth(1)).toBeVisible();
  expect(await overflows(page), '/bn/companion with the safety panel').toBe(false);

  for (const path of [
    '/bn/companion/notebook',
    '/bn/companion/contacts',
    '/bn/companion/settings',
    '/bn/contact-invite/none',
  ]) {
    await page.goto(path);
    await expect(page.locator('main')).toBeVisible();
    expect(await overflows(page), path).toBe(false);
  }

  const admin = await newAdmin(browser, baseURL, '/admin/risk-rules');
  await admin.page.goto('/bn/admin/risk-rules');
  // on a phone the shell menu button comes first; open a rule set's own action
  const edit = admin.page.locator('main [data-slot="card"] button').first();
  await expect(edit).toBeVisible();
  expect(await overflows(admin.page), '/bn/admin/risk-rules').toBe(false);
  await edit.click();
  await expect(admin.page.locator('#draft-title')).toBeVisible();
  expect(await overflows(admin.page), '/bn/admin/risk-rules editor').toBe(false);
  await admin.page.context().close();
});

for (const locale of ['', '/bn']) {
  test(`admin console and settings: no horizontal scroll at 320 px (${locale || 'en'}) (layout)`, async ({
    browser,
    baseURL,
  }, info) => {
    test.skip(info.project.name !== 'mobile', 'the width is fixed, one project is enough');
    const { email, page } = await newAdmin(browser, baseURL, '/admin');
    const paths = [
      '/admin',
      '/admin/users',
      '/admin/audit',
      '/admin/safety',
      '/admin/crisis',
      '/admin/announcements',
      '/admin/failed-events',
      '/account/profile',
      '/account/security',
      '/account/preferences',
    ];
    for (const path of paths) {
      await page.goto(locale + path);
      await expect(page.locator('main')).toBeVisible();
      await page.waitForLoadState('networkidle');
      expect(await overflows(page), `${locale}${path}`).toBe(false);
    }
    await page.goto(`${locale}/admin/users`);
    await page.locator('#user-q').fill(email);
    await page.locator('main a[href*="/admin/users/"]').first().click();
    await expect(page.locator('main h1')).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(await overflows(page), `${locale}/admin/users/<id>`).toBe(false);
    await page.context().close();
  });
}

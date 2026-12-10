import { expect, test } from '@playwright/test';
import { adminNav } from './support/admin';
import { noHorizontalScroll } from './support/assessment';
import { newAdmin } from './support/group-admin';

test('AD3 the admin shell shows tabs on wide screens and a menu on narrow ones', async ({
  browser,
  baseURL,
}) => {
  const { page } = await newAdmin(browser, baseURL, '/admin');
  await page.goto('/admin');
  const width = page.viewportSize()!.width;
  const nav = adminNav(page);
  if (width >= 1024) {
    await expect(nav.getByRole('link', { name: 'Audit trail' })).toBeVisible();
    await expect(nav.getByRole('button')).toBeHidden();
  } else {
    await expect(nav.getByRole('link', { name: 'Audit trail' })).toBeHidden();
    await nav.getByRole('button', { name: 'Overview' }).click();
    await page.getByRole('menuitem', { name: 'Crisis numbers' }).click();
    await expect(page).toHaveURL(/\/admin\/crisis$/);
    await expect(nav.getByRole('button', { name: 'Crisis numbers' })).toBeVisible();
  }
  for (const path of ['/admin/users', '/admin/audit', '/admin/crisis', '/admin/announcements']) {
    await page.goto(path);
    await expect(page.locator('main h1')).toBeVisible();
    await noHorizontalScroll(page);
  }
});

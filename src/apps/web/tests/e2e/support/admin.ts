import { expect, type Locator, type Page } from '@playwright/test';

export const reasonDialog = (page: Page) => page.getByRole('dialog');

export async function confirmWithReason(page: Page, button: string, reason = 'e2e check') {
  const dialog = reasonDialog(page);
  await dialog.getByLabel('Reason').fill(reason);
  await dialog.getByRole('button', { name: button, exact: true }).click();
  await expect(dialog).toBeHidden();
}

export async function openPerson(page: Page, email: string) {
  await page.goto('/admin/users');
  await page.locator('#user-q').fill(email);
  await page.getByRole('link', { name: new RegExp(email) }).click();
  await expect(page.getByRole('heading', { level: 1, name: /.+/ })).toBeVisible();
  await expect(page.getByText(email, { exact: true })).toBeVisible();
}

export const adminNav = (page: Page): Locator =>
  page.getByRole('navigation', { name: 'Admin sections' });

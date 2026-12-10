import { expect, test } from '@playwright/test';
import { confirmWithReason, openPerson } from './support/admin';
import { createUser } from './support/flows';
import { enter, newAdmin, userIdOf } from './support/group-admin';

test('AD1 an admin grants the facilitator role after 2FA and the audit page lists it', async ({
  browser,
  baseURL,
}) => {
  const { page } = await newAdmin(browser, baseURL, '/admin/users');
  const member = await createUser(browser, baseURL, 'adr');
  await openPerson(page, member);
  await page.getByLabel('Facilitator').check();
  await page.getByRole('button', { name: 'Save roles' }).click();
  await confirmWithReason(page, 'Save roles', 'e2e grants facilitator');
  await page.reload();
  await expect(page.getByLabel('Facilitator')).toBeChecked();

  await page.goto('/admin/audit');
  await page.locator('#audit-target').fill(userIdOf(member));
  const row = page.getByRole('listitem').filter({ hasText: 'user.role.changed' });
  await expect(row.first()).toBeVisible();
  await expect(row.first()).toContainText('Reason: e2e grants facilitator');
});

test('AD2 suspending a member signs them out', async ({ browser, baseURL }) => {
  const { page } = await newAdmin(browser, baseURL, '/admin/users');
  const member = await createUser(browser, baseURL, 'ads');
  const memberPage = await enter(browser, baseURL, member, '/account/profile');
  await openPerson(page, member);
  await page.getByRole('button', { name: 'Suspend', exact: true }).click();
  await confirmWithReason(page, 'Suspend', 'e2e suspends');
  await expect(page.getByRole('button', { name: 'Restore', exact: true })).toBeVisible();

  await memberPage.goto('/account/profile');
  await expect(memberPage).toHaveURL(/sign-in/);
  await memberPage.context().close();
});

import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { confirmWithReason } from './support/admin';
import { enter, newAdmin, newFacilitator } from './support/group-admin';

test('AD5 an announcement reaches a facilitator inbox', async ({ browser, baseURL }) => {
  const { page: admin } = await newAdmin(browser, baseURL, '/admin/announcements');
  const email = await newFacilitator(browser, baseURL, admin);
  const inbox = await enter(browser, baseURL, email, '/notifications');
  const title = `E2E notice ${randomUUID().slice(0, 6)}`;

  await admin.locator('#ann-title-En').fill(title);
  await admin.locator('#ann-body-En').fill('Read this e2e message.');
  await admin.locator('#ann-title-Bn').fill('পরীক্ষার নোটিশ');
  await admin.locator('#ann-body-Bn').fill('এই বার্তাটি পড়ুন।');
  await admin.getByLabel('Who receives it').selectOption({ label: 'Facilitators' });
  await admin.getByRole('button', { name: 'Review and send' }).click();
  await confirmWithReason(admin, 'Send', 'e2e announcement');
  await expect(admin.getByText(title)).toBeVisible();

  await expect(async () => {
    await inbox.reload();
    await expect(inbox.getByText(title)).toBeVisible({ timeout: 3000 });
  }).toPass({ timeout: 60_000 });
  await inbox.context().close();
});

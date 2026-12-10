import { expect, test, type Page } from '@playwright/test';
import { noHorizontalScroll } from './support/assessment';
import { revokeSessions } from './support/db';
import { registerAndSignIn } from './support/flows';

const failPut = (page: Page, status: number) =>
  page.route('**/v1/profile/research-consent', (route) =>
    route.request().method() === 'PUT'
      ? route.fulfill({
          status,
          contentType: 'application/problem+json',
          body: JSON.stringify({ type: 'about:blank', title: 'x', status, code: 'server' }),
        })
      : route.continue(),
  );

const put = (page: Page) =>
  page.waitForResponse(
    (r) => r.url().endsWith('/v1/profile/research-consent') && r.request().method() === 'PUT',
  );

async function turnOn(page: Page) {
  await page.getByRole('button', { name: 'Read and allow research use' }).click();
  const dialog = page.getByRole('dialog', { name: 'Before you allow research use' });
  const confirm = dialog.getByRole('button', { name: 'Allow research use' });
  await expect(confirm).toBeDisabled();
  await dialog.getByRole('checkbox').check();
  await confirm.click();
}

test('R11 turn on through the dialog, reload shows on; turn off in one tap', async ({ page }) => {
  await registerAndSignIn(page, 'r11', '/account/preferences');
  await expect(page.getByText('Research use is off.')).toBeVisible();
  await page.getByRole('button', { name: 'Read and allow research use' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText(/random research id/)).toBeVisible();
  await expect(dialog.getByText(/Small numbers are never shown/)).toBeVisible();
  await expect(dialog.getByText(/\d/)).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByText('Research use is off.')).toBeVisible();
  await Promise.all([put(page), turnOn(page)]);
  await expect(page.getByText('Research use is on.')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Research use is on.')).toBeVisible();
  await Promise.all([
    put(page),
    page.getByRole('button', { name: 'Turn off research use' }).click(),
  ]);
  await expect(page.getByText('Research use is off.')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Research use is off.')).toBeVisible();
});

test('R11 a failing PUT reverts the switch and shows the message', async ({ page }) => {
  await registerAndSignIn(page, 'r11f', '/account/preferences');
  await failPut(page, 503);
  await turnOn(page);
  await expect(page.getByText(/could not change research use/)).toBeVisible();
  await expect(page.getByText('Research use is off.')).toBeVisible();
});

test('R12 turning research consent on leaves calibration consent off', async ({ page }) => {
  await registerAndSignIn(page, 'r12', '/account/preferences');
  await Promise.all([put(page), turnOn(page)]);
  await expect(page.getByText('Research use is on.')).toBeVisible();
  await expect(page.getByText('Sharing is off.')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Research use is on.')).toBeVisible();
  await expect(page.getByText('Sharing is off.')).toBeVisible();
});

test('R13 expired session on PUT detours with next and returns to the page', async ({ page }) => {
  const email = await registerAndSignIn(page, 'r13', '/account/preferences');
  await expect(page.getByText('Research use is off.')).toBeVisible();
  revokeSessions(email);
  await turnOn(page);
  await expect(page).toHaveURL(/sign-in\?next=%2Faccount%2Fpreferences&expired=1/);
});

test('R14 Bangla at 360 without horizontal scroll', async ({ page }) => {
  await registerAndSignIn(page, 'r14', '/account/preferences');
  await page.goto('/bn/account/preferences');
  await page.setViewportSize({ width: 360, height: 740 });
  await expect(page.getByText('গবেষণায় ব্যবহার বন্ধ আছে।')).toBeVisible();
  await page.getByRole('button', { name: 'পড়ে গবেষণায় ব্যবহারের অনুমতি দিন' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await noHorizontalScroll(page);
  await page.setViewportSize({ width: 320, height: 740 });
  await noHorizontalScroll(page);
});

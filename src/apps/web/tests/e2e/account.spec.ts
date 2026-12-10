import { expect, test } from '@playwright/test';
import { resetRateLimits } from './support/db';
import { PASSWORD, enableTwoFactor, registerAndSignIn, section } from './support/flows';
import { databaseNames, setupPassphraseVault } from './support/vault';

test('C1 profile edit persists, validates the date of birth and can be cleared', async ({
  page,
}) => {
  await registerAndSignIn(page, 'c1');
  const dob = page.locator('input[name=dateOfBirth]');
  await page.locator('input[name=name]').fill('Renamed Tester');
  await dob.fill('1990-05-02');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Profile saved')).toBeVisible();
  await page.reload();
  await expect(page.locator('input[name=name]')).toHaveValue('Renamed Tester');
  await expect(dob).toHaveValue('1990-05-02');

  await dob.fill('2020-01-01');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('You must be at least 13 years old.')).toBeVisible();

  await dob.fill('');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Profile saved')).toBeVisible();
  await page.reload();
  await expect(dob).toHaveValue('');
});

test('C2 C3 two-factor: wrong code, backup codes warning, then turn off', async ({ page }) => {
  await registerAndSignIn(page, 'c2', '/account/security');
  const card = section(page, 'Two-factor authentication');
  await card.getByRole('button', { name: 'Turn on' }).click();
  await card.locator('input[name=password]').fill(PASSWORD);
  await card.getByRole('button', { name: 'Turn on' }).click();
  await expect(card.getByRole('img', { name: 'QR code for your authenticator app' })).toBeVisible();
  await card.locator('input[name=code]').fill('000000');
  await card.getByRole('button', { name: 'Verify and turn on' }).click();
  await expect(card.getByText('That code is not right')).toBeVisible();
  await card.getByRole('button', { name: 'Cancel' }).click();
  await expect(card.getByText('Two-factor authentication is off.')).toBeVisible();

  const { codes } = await enableTwoFactor(page);
  expect(codes.length).toBeGreaterThanOrEqual(8);

  await card.getByRole('button', { name: 'Turn off' }).click();
  await card.locator('input[name=password]').fill(PASSWORD);
  await card.getByRole('button', { name: 'Turn off' }).click();
  await expect(card.getByText('Two-factor authentication is off.')).toBeVisible();
});

test('C7 unsaved backup codes warn on reload until they are saved', async ({ page }) => {
  await registerAndSignIn(page, 'c7', '/account/security');
  const card = section(page, 'Two-factor authentication');
  const warned = () =>
    page.evaluate(() => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    });
  await card.getByRole('button', { name: 'Turn on' }).click();
  await card.locator('input[name=password]').fill(PASSWORD);
  await card.getByRole('button', { name: 'Turn on' }).click();
  const secret = (await card.locator('code').textContent()) ?? '';
  const { totp } = await import('./support/totp');
  await card.locator('input[name=code]').fill(totp(secret));
  await card.getByRole('button', { name: 'Verify and turn on' }).click();
  await expect(card.getByRole('heading', { name: 'Your backup codes' })).toBeVisible();
  expect(await warned()).toBe(true);
  await card.getByRole('button', { name: 'I have saved them' }).click();
  expect(await warned()).toBe(false);
});

test('C4 sessions: list, revoke one, sign out the others', async ({
  page,
  playwright,
  baseURL,
}) => {
  const email = await registerAndSignIn(page, 'c4', '/account/security');
  const other = await playwright.request.newContext({
    ...(baseURL && { baseURL }),
    extraHTTPHeaders: { origin: baseURL ?? '' },
  });
  resetRateLimits();
  for (let i = 0; i < 2; i++) {
    const res = await other.post('/v1/auth/sign-in/email', { data: { email, password: PASSWORD } });
    expect(res.ok()).toBe(true);
  }
  await page.reload();
  const card = section(page, 'Active sessions');
  const rows = card.locator('li');
  await expect(rows).toHaveCount(3);
  await expect(card.getByText('This device')).toHaveCount(1);
  await card.getByRole('button', { name: 'Sign out', exact: true }).first().click();
  await expect(rows).toHaveCount(2);
  await card.getByRole('button', { name: 'Sign out other devices' }).click();
  await expect(rows).toHaveCount(1);
  await other.dispose();
});

test('C5 V12 delete account: confirm and password required, wipes the device key database', async ({
  page,
}) => {
  await registerAndSignIn(page, 'c5');
  await setupPassphraseVault(page, 'my vault passphrase 1', true);
  expect(await databaseNames(page)).toContain('serenite-vault');
  await page.goto('/account/security');

  const card = section(page, 'Delete account');
  await card.getByRole('button', { name: 'Delete my account' }).click();
  await card.getByRole('button', { name: 'Delete account' }).click();
  await expect(card.getByText('Tick the box to continue.')).toBeVisible();
  await card.getByRole('checkbox', { name: 'I understand this cannot be undone' }).check();
  await card.locator('input[name=password]').fill('not the password 1');
  await card.getByRole('button', { name: 'Delete account' }).click();
  await expect(card.getByText('That password is not right.')).toBeVisible();
  await expect(page).toHaveURL(/\/account\/security$/);

  await card.locator('input[name=password]').fill(PASSWORD);
  await card.getByRole('button', { name: 'Delete account' }).click();
  await expect(page).toHaveURL(/\/$/);
  expect(await databaseNames(page)).not.toContain('serenite-vault');
  await page.goto('/account');
  await expect(page).toHaveURL(/sign-in\?next=%2Faccount/);
});

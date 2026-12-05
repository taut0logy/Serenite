import { expect, test, type Page } from '@playwright/test';
import { ageSessions, bumpVaultVersion } from './support/db';
import { PASSPHRASE, PASSWORD, registerAndSignIn, submitSignIn } from './support/flows';
import {
  VAULT_PATH,
  chooseMode,
  databaseNames,
  dropDeviceKeys,
  expectMode,
  fillPassphrase,
  finishSetup,
  recoveryWords,
  setupPassphraseVault,
} from './support/vault';

const unlockTitle = (page: Page) => page.getByText('Unlock your private entries');

test('V1 managed setup: nothing preselected, Continue disabled, choice persists', async ({
  page,
}) => {
  await registerAndSignIn(page, 'v1');
  await page.goto(VAULT_PATH);
  const radios = page.getByRole('radio');
  await expect(radios).toHaveCount(2);
  for (const radio of await radios.all()) await expect(radio).not.toBeChecked();
  await expect(page.getByRole('button', { name: 'Continue' })).toBeDisabled();
  await chooseMode(page, 'Keep it simple');
  await expectMode(page, 'Keep it simple');
  await page.reload();
  await expectMode(page, 'Keep it simple');
});

test('V2 V3 V4 V5 passphrase setup, abandon, unlock, wrong passphrase, recovery phrase', async ({
  page,
}) => {
  await registerAndSignIn(page, 'v2');
  await page.goto(VAULT_PATH);
  await chooseMode(page, 'Only me');
  await fillPassphrase(page, PASSPHRASE);
  await recoveryWords(page);

  // V2: leaving before the phrase is confirmed saves nothing
  await page.goto(VAULT_PATH);
  await expect(page.getByRole('radio')).toHaveCount(2);

  await chooseMode(page, 'Only me');
  await page.locator('input[name=passphrase]').fill(PASSPHRASE);
  await page.locator('input[name=repeat]').fill('my vault passphrase 2');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('The passphrases do not match.')).toBeVisible();
  await fillPassphrase(page, PASSPHRASE);
  const phrase = await recoveryWords(page);
  await page.getByRole('button', { name: 'Save and finish' }).click();
  await expect(page.getByText('Tick the box to continue.')).toBeVisible();
  await finishSetup(page);
  await expectMode(page, 'Only me');

  await dropDeviceKeys(page);
  await page.reload();
  await expectMode(page, 'Only me');
  await page.getByRole('button', { name: 'Switch to Keep it simple' }).click();
  await expect(unlockTitle(page)).toBeVisible();

  await page.locator('input[name=secret]').fill('wrong passphrase!!');
  await page.getByRole('button', { name: 'Unlock' }).click();
  await expect(page.getByText('That passphrase does not open your entries.')).toBeVisible();

  await page.getByRole('button', { name: 'Use recovery phrase instead' }).click();
  await page.locator('input[name=secret]').fill('abandon abandon abandon');
  await page.getByRole('button', { name: 'Unlock' }).click();
  await expect(page.getByText('does not open your entries')).toBeVisible();
  await page.locator('input[name=secret]').fill(phrase);
  await page.getByRole('button', { name: 'Unlock' }).click();
  await expect(page.getByRole('heading', { name: 'Choose a passphrase' })).toBeVisible();
  await fillPassphrase(page, 'brand new passphrase 9');
  await expectMode(page, 'Keep it simple');
});

test('V6 V15 lost both: honest explanation, explicit confirm, start over', async ({ page }) => {
  await registerAndSignIn(page, 'v6');
  await setupPassphraseVault(page, PASSPHRASE);
  await dropDeviceKeys(page);
  await page.reload();
  await page.getByRole('button', { name: 'Switch to Keep it simple' }).click();
  await page.getByRole('button', { name: 'I lost both' }).click();
  await expect(page.getByText('cannot be opened again')).toBeVisible();
  await page.getByRole('button', { name: 'Start over' }).click();
  await expect(page.getByText('Tick the box to continue.')).toBeVisible();
  await page.getByRole('checkbox', { name: /old private entries will not be readable/ }).check();
  await page.getByRole('button', { name: 'Start over' }).click();
  await fillPassphrase(page, 'fresh start passphrase 3');
  await recoveryWords(page);
  await finishSetup(page);
  await expectMode(page, 'Only me');
});

test('V7 C6 switching needs a fresh sign-in and returns to the same section', async ({ page }) => {
  const email = await registerAndSignIn(page, 'v7');
  await page.goto(VAULT_PATH);
  await chooseMode(page, 'Keep it simple');
  await expectMode(page, 'Keep it simple');

  const section = `${VAULT_PATH}?next=%2Fdiary`;
  ageSessions(email);
  await page.goto(section);
  await page.getByRole('button', { name: 'Switch to Only me' }).click();
  await expect(page.getByText('please sign in again')).toBeVisible();
  await page.getByRole('button', { name: 'Sign in again' }).click();
  await expect(page).toHaveURL(/sign-in\?next=/);
  await expect.poll(() => new URL(page.url()).searchParams.get('next')).toBe(section);
  await submitSignIn(page, email, PASSWORD);
  await expect(page).toHaveURL(section);

  await page.getByRole('button', { name: 'Switch to Only me' }).click();
  await fillPassphrase(page, PASSPHRASE);
  await recoveryWords(page);
  await finishSetup(page);
  await expectMode(page, 'Only me');
});

test('V8 V14 conflict from another device and a stale device key is dropped', async ({ page }) => {
  const email = await registerAndSignIn(page, 'v8');
  await setupPassphraseVault(page, PASSPHRASE, true);
  expect(await databaseNames(page)).toContain('serenite-vault');
  await page.reload();
  await expectMode(page, 'Only me');

  bumpVaultVersion(email);
  await page.getByRole('button', { name: 'Switch to Keep it simple' }).click();
  await expect(page.getByText('settings changed somewhere else')).toBeVisible();
  await expectMode(page, 'Only me');
  await page.getByRole('button', { name: 'Switch to Keep it simple' }).click();
  await expect(unlockTitle(page)).toBeVisible();
});

test('V9 a failing token endpoint shows a retry, not a sign-in redirect', async ({ page }) => {
  await registerAndSignIn(page, 'v9');
  await page.route('**/v1/auth/token', (route) => route.abort());
  await page.goto(VAULT_PATH);
  await expect(page.getByText('Could not load your private entries settings.')).toBeVisible();
  await expect(page).toHaveURL(VAULT_PATH);
  await page.unroute('**/v1/auth/token');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('radio')).toHaveCount(2);
});

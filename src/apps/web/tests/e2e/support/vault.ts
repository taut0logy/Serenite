import { expect, type Page } from '@playwright/test';

export const VAULT_PATH = '/account/private-entries';

export async function chooseMode(page: Page, label: 'Keep it simple' | 'Only me') {
  await page
    .locator('label', { has: page.getByRole('radio', { name: new RegExp(label) }) })
    .click();
  await page.getByRole('button', { name: 'Continue' }).click();
}

export async function fillPassphrase(page: Page, passphrase: string, remember = false) {
  await page.locator('input[name=passphrase]').fill(passphrase);
  await page.locator('input[name=repeat]').fill(passphrase);
  if (remember) await page.getByRole('checkbox', { name: 'Remember on this device' }).check();
  await page.getByRole('button', { name: 'Continue' }).click();
}

export async function recoveryWords(page: Page): Promise<string> {
  const items = page.locator('ol.font-mono li');
  await expect(items).toHaveCount(12);
  return (await items.allInnerTexts()).map((w) => w.replace(/^\d+\.\s*/, '').trim()).join(' ');
}

export async function finishSetup(page: Page) {
  await page.getByRole('checkbox', { name: 'I have saved my recovery phrase' }).check();
  await page.getByRole('button', { name: 'Save and finish' }).click();
}

export const expectMode = (page: Page, label: 'Keep it simple' | 'Only me') =>
  expect(page.getByText(`Current protection: ${label}`)).toBeVisible();

export async function setupPassphraseVault(page: Page, passphrase: string, remember = false) {
  await page.goto(VAULT_PATH);
  await chooseMode(page, 'Only me');
  await fillPassphrase(page, passphrase, remember);
  const phrase = await recoveryWords(page);
  await finishSetup(page);
  await expectMode(page, 'Only me');
  return phrase;
}

export const dropDeviceKeys = (page: Page) =>
  page.evaluate(
    () =>
      new Promise((done) => {
        const req = indexedDB.deleteDatabase('serenite-vault');
        req.onsuccess = req.onerror = req.onblocked = () => done(null);
      }),
  );

export const databaseNames = (page: Page) =>
  page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name));

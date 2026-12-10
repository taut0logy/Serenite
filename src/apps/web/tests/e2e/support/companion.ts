import { expect, type Browser, type Page } from '@playwright/test';
import { registerAndSignIn } from './flows';
import { newAdmin } from './group-admin';
import { VAULT_PATH, chooseMode, expectMode } from './vault';

// Signed rule sets are global: these phrases are typed by nobody else.
export const LEVEL2 = 'e2e-steady-river';
export const LEVEL3 = 'e2e-tell-contacts';
export const REPLY = 'I hear you. Tell me more.';

let signed = false;

export async function ensureRules(browser: Browser, baseURL: string | undefined) {
  if (signed) return;
  const { page } = await newAdmin(browser, baseURL, '/admin/risk-rules');
  await expect(page.getByRole('heading', { name: 'Risk phrases' })).toBeVisible();
  await page
    .getByRole('button', { name: /^(Edit as a new draft|Start a new draft from this one)$/ })
    .first()
    .click();
  const phrases = page.getByLabel('Phrase', { exact: true });
  const present = await phrases.evaluateAll((els) =>
    els.map((el) => (el as HTMLInputElement).value),
  );
  if (present.includes(LEVEL2) && present.includes(LEVEL3)) {
    await page.context().close();
    signed = true;
    return;
  }
  for (const [phrase, level] of [
    [LEVEL2, 'Call a responder'],
    [LEVEL3, 'Tell contacts'],
  ] as const) {
    await page.getByRole('button', { name: 'Add a phrase' }).click();
    await page.getByLabel('Phrase', { exact: true }).last().fill(phrase);
    await page.getByLabel('What happens').last().selectOption({ label: level });
  }
  const versions = page.getByRole('heading', { level: 2, name: /^Version \d+/ });
  const before = await versions.count();
  await page.getByRole('button', { name: 'Save as a new draft' }).click();
  await expect(page.getByText('Draft saved.')).toBeVisible();
  // newest first: sign only after the new draft's card is listed
  await expect(versions).toHaveCount(before + 1);
  await page.getByRole('button', { name: 'Sign off', exact: true }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Sign off', exact: true }).click();
  await expect(page.getByText('Version signed off.')).toBeVisible();
  await expect(page.getByText('In use').first()).toBeVisible();
  await page.context().close();
  signed = true;
}

export async function openCompanion(page: Page, tag: string, voice: 'Male' | 'Female' = 'Female') {
  const email = await registerAndSignIn(page, tag);
  await page.goto(VAULT_PATH);
  await chooseMode(page, 'Keep it simple');
  await expectMode(page, 'Keep it simple');
  await page.goto('/companion');
  await page.getByRole('radio', { name: new RegExp(`^${voice}`) }).check({ force: true });
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.getByRole('log', { name: 'Conversation' })).toBeVisible();
  return email;
}

export const replies = (page: Page) => page.getByRole('log').getByText(REPLY);

export async function say(page: Page, text: string, expected: number) {
  await page.getByLabel('Your message').fill(text);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(replies(page)).toHaveCount(expected);
}

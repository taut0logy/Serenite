import { expect, test } from '@playwright/test';
import { confirmWithReason } from './support/admin';
import { answerUntil, crisisPanel, startSitting } from './support/assessment';
import { newAdmin } from './support/group-admin';

test.describe.configure({ timeout: 240_000 });

test('AD4 a crisis draft signed by a second admin goes live and the assessment panel shows it', async ({
  browser,
  baseURL,
}) => {
  const number = `0961155${Math.floor(1000 + Math.random() * 9000)}`;
  const { page: drafter } = await newAdmin(browser, baseURL, '/admin/crisis');
  const { page: signer } = await newAdmin(browser, baseURL, '/admin/crisis');

  await drafter.getByRole('button', { name: 'Start a new draft' }).click();
  const entries = drafter.locator('fieldset');
  const count = await entries.count();
  for (let i = 0; i < count; i++) {
    for (const [en, bn] of [
      [`nameEn-${i}`, `nameBn-${i}`],
      [`noteEn-${i}`, `noteBn-${i}`],
    ] as const) {
      const needsBn = (await drafter.locator(`#${en}`).inputValue()) !== '';
      if (needsBn && (await drafter.locator(`#${bn}`).inputValue()) === '')
        await drafter.locator(`#${bn}`).fill('বাংলা লেখা');
    }
  }
  await drafter.locator('#number-0').fill(number);
  await drafter.getByRole('button', { name: 'Save draft' }).click();
  await expect(drafter.locator('article', { hasText: number })).toBeVisible();

  await signer.goto('/admin/crisis');
  const card = signer.locator('article', { hasText: number });
  await card.getByRole('button', { name: 'Sign', exact: true }).click();
  await signer
    .locator('#crisis-verified-on')
    .fill(new Date(Date.now() - 86_400_000).toISOString().slice(0, 10));
  await confirmWithReason(signer, 'Sign', 'e2e verified the numbers');
  await expect(signer.locator('section[aria-labelledby=crisis-live] article')).toContainText(
    number,
  );

  await expect
    .poll(async () => (await signer.request.get('/v1/crisis-resources')).text(), {
      timeout: 60_000,
    })
    .toContain(number);

  const member = await browser.newContext({ ...(baseURL && { baseURL }) });
  const page = await member.newPage();
  await startSitting(page, 'crn');
  await answerUntil(page, 'last', 'crisis');
  await expect(crisisPanel(page).locator(`a[href="tel:${number}"]`)).toBeVisible();
  await member.close();
});

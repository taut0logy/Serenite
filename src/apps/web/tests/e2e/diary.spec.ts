import { expect, test, type Page } from '@playwright/test';
import { registerAndSignIn, section } from './support/flows';
import { VAULT_PATH, chooseMode, expectMode } from './support/vault';

const calendar = (page: Page, source: 'user' | 'ai') =>
  page.locator(`ol[aria-label="Calendar of days"] [data-source="${source}"]`);

const write = async (page: Page, text: string, mood?: string) => {
  await page.getByLabel('Write here').first().fill(text);
  if (mood) await page.getByRole('button', { name: mood, exact: true }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).first().click();
};

test('D1-D14 diary: write, edit, mood map, delete everything', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'the layout spec covers the small screens');
  await registerAndSignIn(page, 'diary');
  await page.goto(VAULT_PATH);
  await chooseMode(page, 'Keep it simple');
  await expectMode(page, 'Keep it simple');

  await page.goto('/diary');
  await expect(page.getByText('Nothing written for this day yet.')).toBeVisible();
  await write(page, 'I am sad about work today. I could not sleep.', 'Low');
  await expect(page.getByText('I am sad about work today', { exact: true })).toBeVisible();
  await expect(page.getByText('Summary', { exact: true })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Themes' }).getByText('sleep')).toBeVisible();

  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByLabel('Write here').last().fill('I am sad about work today. Sleep came easier.');
  await page.getByRole('button', { name: 'Save', exact: true }).last().click();
  await expect(page.getByText('Sleep came easier.')).toBeVisible();

  await page.getByRole('button', { name: 'Day before' }).click();
  await write(page, 'A happy walk by the river.');
  await expect(page.getByText('Summary', { exact: true })).toBeVisible();

  await page.getByRole('link', { name: 'Open the mood map' }).click();
  const earlierMonth = new Date().getDate() === 1;
  await expect(page.getByRole('heading', { name: 'Mood map' })).toBeVisible();
  await expect(calendar(page, 'user')).toHaveCount(1);
  await expect(calendar(page, 'user')).toHaveAttribute('aria-label', /Low, you picked/);
  await page.getByRole('button', { name: 'sleep', exact: true }).click();
  await expect(page.getByRole('button', { name: 'sleep', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  if (earlierMonth) await page.getByRole('button', { name: 'Earlier month' }).click();
  await expect(calendar(page, 'ai')).toHaveCount(1);
  await expect(calendar(page, 'ai')).toHaveAttribute('aria-label', /the diary read Good/);

  await page.goto('/account/security');
  const diary = section(page, 'Delete my diary');
  await diary.getByRole('button', { name: 'Delete everything' }).click();
  const dialog = page.getByRole('dialog');
  const confirm = dialog.getByRole('button', { name: 'Delete everything' });
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel('Type delete to confirm').fill('delete');
  await confirm.click();
  await expect(page.getByText('Your diary is deleted.')).toBeVisible();

  await page.goto('/diary/map');
  await expect(page.getByText('Nothing on the map yet.')).toBeVisible();
  await expect(calendar(page, 'user')).toHaveCount(0);
  await expect(calendar(page, 'ai')).toHaveCount(0);
});

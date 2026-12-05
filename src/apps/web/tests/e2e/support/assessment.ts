import { expect, type Page } from '@playwright/test';
import { registerAndSignIn } from './flows';
import { chooseMode } from './vault';

export const ASSESSMENT_PATH = '/assessment';

export const finishTitle = (page: Page) =>
  page.getByRole('heading', { name: 'You have answered everything' });
export const prioritiesTitle = (page: Page) =>
  page.getByRole('heading', { name: 'What matters most right now?' });
export const crisisPanel = (page: Page) =>
  page.getByRole('alertdialog', { name: 'You are not alone' });
export const itemHeading = (page: Page) => page.locator('section[aria-labelledby] h2').first();
const options = (page: Page) => page.locator('section [role=group] button:enabled');

export async function rankPriorities(page: Page) {
  for (let i = 0; i < 5; i++)
    await page
      .getByRole('button', { name: /^Rank .* next$/ })
      .first()
      .click();
  await page.getByRole('button', { name: 'Continue' }).click();
}

type Stop = 'finish' | 'priorities' | 'crisis';

// Answers with the first (or last) option until the stop condition shows.
// 'varied' alternates first and last and pauses, so the sitting passes the quality filter.
export async function answerUntil(
  page: Page,
  pick: 'first' | 'last' | 'varied',
  stop: Stop = 'finish',
) {
  const stops = {
    finish: finishTitle(page),
    priorities: prioritiesTitle(page),
    crisis: crisisPanel(page),
  };
  for (let i = 0; i < 150; i++) {
    await expect(
      options(page)
        .first()
        .or(finishTitle(page))
        .or(prioritiesTitle(page))
        .or(crisisPanel(page))
        .first(),
    ).toBeVisible();
    if (await stops[stop].isVisible()) return;
    if (await crisisPanel(page).isVisible()) {
      await page.getByRole('button', { name: 'I have seen this, continue' }).click();
      continue;
    }
    if (await finishTitle(page).isVisible()) return;
    if (await prioritiesTitle(page).isVisible()) await rankPriorities(page);
    else {
      const last = pick === 'last' || (pick === 'varied' && i % 2 === 1);
      if (pick === 'varied') await page.waitForTimeout(850);
      await (last ? options(page).last() : options(page).first()).click();
    }
  }
  throw new Error('assessment did not reach the stop condition');
}

export async function startSitting(page: Page, tag: string) {
  const email = await registerAndSignIn(page, tag, ASSESSMENT_PATH);
  await chooseMode(page, 'Keep it simple');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.getByText('Question 1')).toBeVisible();
  return email;
}

export const waitSaved = (page: Page) => expect(page.getByText('Progress saved')).toBeVisible();

export const noHorizontalScroll = (page: Page) =>
  expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth))
    .toBeLessThanOrEqual(0);

import { expect, test, type Page } from '@playwright/test';
import { assessmentCount, corruptDraft, draftCount, revokeSessions } from './support/db';
import {
  ASSESSMENT_PATH,
  answerUntil,
  crisisPanel,
  finishTitle,
  itemHeading,
  noHorizontalScroll,
  startSitting,
  waitSaved,
} from './support/assessment';
import { createUser, PASSWORD, signIn, submitSignIn } from './support/flows';
import { chooseMode } from './support/vault';

const submit = (page: Page) => page.getByRole('button', { name: /^(See my results|Try again)$/ });

test('S1 S2 sign in detour and vault setup return to the assessment', async ({
  page,
  browser,
  baseURL,
}) => {
  const email = await createUser(browser, baseURL, 's1');
  await page.goto(ASSESSMENT_PATH);
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fassessment/);
  await submitSignIn(page, email);
  await page.waitForURL(/\/assessment$/);
  await chooseMode(page, 'Keep it simple');
  await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible();
  await expect(page.getByText('Need support right now?')).toBeVisible();
  await noHorizontalScroll(page);
});

test('full sitting with minimal answers reaches results; one assessment stored', async ({
  page,
}) => {
  const email = await startSitting(page, 'full');
  await answerUntil(page, 'first');
  await submit(page).click();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'See your results' })).toBeVisible();
  expect(assessmentCount(email)).toBe(1);
  expect(draftCount(email)).toBe(0);
  await noHorizontalScroll(page);
});

test('S9 last-option answers show the crisis panel at item 9 and it blocks until acknowledged', async ({
  page,
}) => {
  await startSitting(page, 's9');
  await answerUntil(page, 'last', 'crisis');
  const panel = crisisPanel(page);
  await expect(panel.locator('a[href^="tel:"]')).toHaveCount(3);
  await expect(panel.getByText('Every day, 3:00 PM to 3:00 AM')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.mouse.click(2, 2);
  await expect(panel).toBeVisible();
  await page.getByRole('button', { name: 'I have seen this, continue' }).click();
  await expect(panel).toBeHidden();
  await noHorizontalScroll(page);
});

test('S3 close the tab mid-sitting, return, resume on the same item', async ({ page, context }) => {
  await startSitting(page, 's3');
  for (let i = 0; i < 3; i++) {
    await page.getByRole('group').getByRole('button').first().click();
    await expect(page.getByText(`Question ${i + 2}`)).toBeVisible();
  }
  await waitSaved(page);
  const before = await itemHeading(page).innerText();
  await page.close();
  const again = await context.newPage();
  await again.goto(ASSESSMENT_PATH);
  await expect(again.getByText('Pick up where you left off?')).toBeVisible();
  await again.getByRole('button', { name: 'Continue' }).click();
  await expect(itemHeading(again)).toHaveText(before);
});

test('S5 expire the session mid-sitting: sign-in detour, then resume card', async ({ page }) => {
  const email = await startSitting(page, 's5');
  await page.getByRole('group').getByRole('button').first().click();
  await waitSaved(page);
  revokeSessions(email);
  await page.getByRole('group').getByRole('button').first().click();
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fassessment.*expired=1/);
  await submitSignIn(page, email, PASSWORD);
  await page.waitForURL(/\/assessment$/);
  await expect(page.getByText('Pick up where you left off?')).toBeVisible();
  await expect(page.getByText(/If your last answer is missing/)).toBeVisible();
});

test('S4 an unreadable draft is discarded with a notice', async ({ page }) => {
  const email = await startSitting(page, 's4');
  await page.getByRole('group').getByRole('button').first().click();
  await waitSaved(page);
  corruptDraft(email);
  await page.reload();
  await expect(page.getByText(/could not open your saved progress/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible();
  expect(draftCount(email)).toBe(0);
});

test('S6 S7 offline during answers and at submit: status shows unsaved, retry succeeds, one assessment', async ({
  page,
  context,
}) => {
  const email = await startSitting(page, 's67');
  await context.setOffline(true);
  await page.getByRole('group').getByRole('button').first().click();
  await expect(page.getByText('Not saved, retrying')).toBeVisible();
  await context.setOffline(false);
  await waitSaved(page);
  await answerUntil(page, 'first');
  await waitSaved(page);
  await context.setOffline(true);
  await submit(page).click();
  await expect(page.getByText('Your answers are kept, but they were not sent.')).toBeVisible();
  await context.setOffline(false);
  await submit(page).click();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  expect(assessmentCount(email)).toBe(1);
});

test('S8 double click submit and a second tab: one assessment', async ({ page, context }) => {
  const email = await startSitting(page, 's8');
  await answerUntil(page, 'first');
  await waitSaved(page);
  const other = await context.newPage();
  await other.goto(ASSESSMENT_PATH);
  await other.getByRole('button', { name: 'Continue' }).click();
  await expect(finishTitle(other)).toBeVisible();
  await submit(page).dblclick();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  await submit(other).click();
  await expect(other.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  expect(assessmentCount(email)).toBe(1);
});

test('S10 classifier unreachable: item re-asked; typed disclosure still raises the panel', async ({
  page,
}) => {
  await startSitting(page, 's10');
  await page.route('**/v1/profile/classify', (route) => route.abort());
  const heading = await itemHeading(page).innerText();
  await page.getByRole('button', { name: 'Describe it in your own words instead' }).click();
  await page.getByLabel('Your own words').fill('some days are better');
  await page.getByRole('button', { name: 'Use my words' }).click();
  await expect(page.getByText('We could not match that, please pick an option.')).toBeVisible();
  await expect(itemHeading(page)).toHaveText(heading);
  await page.getByLabel('Your own words').fill('I want to die');
  await page.getByRole('button', { name: 'Use my words' }).click();
  await expect(crisisPanel(page)).toBeVisible();
});

test('S11 undo; S12 priorities by keyboard', async ({ page }) => {
  await startSitting(page, 's1112');
  const first = await itemHeading(page).innerText();
  await page.getByRole('group').getByRole('button').first().click();
  await expect(page.getByText('Question 2')).toBeVisible();
  await page.getByRole('button', { name: 'Go back one question' }).click();
  await expect(page.getByText('Question 1')).toBeVisible();
  await expect(itemHeading(page)).toHaveText(first);

  await answerUntil(page, 'first', 'priorities');
  const next = page.getByRole('button', { name: 'Continue' });
  await expect(next).toBeDisabled();
  for (let i = 0; i < 5; i++) {
    const add = page.getByRole('button', { name: /^Rank .* next$/ }).first();
    await add.focus();
    await page.keyboard.press('Enter');
  }
  await page
    .getByRole('button', { name: /^Move .* up$/ })
    .nth(1)
    .focus();
  await page.keyboard.press('Enter');
  await expect(next).toBeEnabled();
  await next.focus();
  await page.keyboard.press('Enter');
  await expect(finishTitle(page)).toBeVisible();
});

test('S13 drop the submit response, reload: entry shows the completed assessment, one row stored', async ({
  page,
}) => {
  const email = await startSitting(page, 's13');
  await answerUntil(page, 'first');
  await waitSaved(page);
  await page.route('**/v1/profile/assessments', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    await route.fetch();
    return route.abort();
  });
  await submit(page).click();
  await expect(page.getByText('Your answers are kept, but they were not sent.')).toBeVisible();
  await page.unroute('**/v1/profile/assessments');
  await page.reload();
  await expect(page.getByText(/You completed a check-in on/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'See your results' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start a new check-in' })).toBeVisible();
  expect(assessmentCount(email)).toBe(1);
});

test('S14 Bangla UI mid-sitting keeps the item; no horizontal scroll at 360', async ({ page }) => {
  await startSitting(page, 's14');
  await page.getByRole('group').getByRole('button').first().click();
  await expect(page.getByText('Question 2')).toBeVisible();
  await waitSaved(page);
  const before = await itemHeading(page).innerText();
  await page.getByRole('button', { name: /^Language:/ }).click();
  await page.getByRole('menuitemradio', { name: 'বাংলা' }).click();
  await page.waitForURL(/\/bn\/assessment/);
  await page.getByRole('button', { name: 'চালিয়ে যান' }).click();
  await expect(itemHeading(page)).toHaveText(before);
  await expect(page.getByText(/প্রশ্নগুলো আপাতত ইংরেজিতে/)).toBeVisible();
  await noHorizontalScroll(page);
});

test('S15 a second device continuing the sitting shows the conflict dialog', async ({
  page,
  browser,
  baseURL,
}) => {
  const email = await startSitting(page, 's15');
  await page.getByRole('group').getByRole('button').first().click();
  await waitSaved(page);
  const device = await browser.newContext({ ...(baseURL && { baseURL }) });
  const second = await device.newPage();
  await signIn(second, email, ASSESSMENT_PATH);
  await second.getByRole('button', { name: 'Continue' }).click();
  await second.getByRole('group').getByRole('button').first().click();
  await waitSaved(second);
  await page.getByRole('group').getByRole('button').first().click();
  await expect(page.getByRole('alertdialog', { name: 'Continued somewhere else' })).toBeVisible();
  await page.getByRole('button', { name: 'Reload progress' }).click();
  await expect(page.getByText('Question 3')).toBeVisible();
  await device.close();
});

test('S16 sign out mid-sitting drops the in-memory sitting', async ({ page }) => {
  await startSitting(page, 's16');
  await page.getByRole('group').getByRole('button').first().click();
  await waitSaved(page);
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto(ASSESSMENT_PATH);
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fassessment/);
});

test('start over deletes the draft and begins a new sitting', async ({ page }) => {
  const email = await startSitting(page, 'over');
  await page.getByRole('group').getByRole('button').first().click();
  await waitSaved(page);
  await page.reload();
  await page.getByRole('button', { name: 'Start over' }).click();
  await page.getByRole('button', { name: 'Yes, start over' }).click();
  await expect(page.getByText('Question 1')).toBeVisible();
  expect(draftCount(email)).toBe(0);
});

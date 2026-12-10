import { expect, test, type Page } from '@playwright/test';
import { answerUntil, noHorizontalScroll, startSitting } from './support/assessment';
import { ageAssessments, cloneAssessments, escalateLatest } from './support/results-db';
import { revokeSessions } from './support/db';
import { registerAndSignIn } from './support/flows';
import { chooseMode } from './support/vault';

const RESULTS = '/assessment/results';

async function sit(page: Page, tag: string) {
  const email = await startSitting(page, tag);
  await answerUntil(page, 'first');
  await page.getByRole('button', { name: /^(See my results|Try again)$/ }).click();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  return email;
}

test('R1 R2 results after a sitting and the empty state before one', async ({ page }) => {
  await registerAndSignIn(page, 'r2', RESULTS);
  await expect(page.getByRole('heading', { name: 'No check-in yet' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Start a check-in' })).toBeVisible();
  await noHorizontalScroll(page);
  await page.goto('/assessment');
  await chooseMode(page, 'Keep it simple');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await answerUntil(page, 'first');
  await page.getByRole('button', { name: 'See my results' }).click();
  await page.getByRole('link', { name: 'See your results' }).click();
  await expect(page.getByRole('heading', { name: /^Your latest check-in/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Since your last check-in' })).toBeVisible();
  await expect(page.getByText(/Once you have completed two check-ins/)).toBeVisible();
  await expect(
    page.getByText('A longer bar means this came up more in your answers.'),
  ).toBeVisible();
  await expect(page.getByText(/theta|\d\.\d\d/)).toHaveCount(0);
  await noHorizontalScroll(page);
});

test('R3 R4 members see only the latest check-in; comparison appears with two', async ({
  page,
}) => {
  const email = await sit(page, 'r3');
  cloneAssessments(email, 12);
  await page.goto(RESULTS);
  await expect(page.getByRole('heading', { name: 'Since your last check-in' })).toBeVisible();
  await expect(page.getByText(/Once you have completed two check-ins/)).toHaveCount(0);
  await expect(page.locator('#history-title')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Show earlier check-ins' })).toHaveCount(0);
  await noHorizontalScroll(page);
});

test('R5 an escalated result shows resources', async ({ page }) => {
  const email = await sit(page, 'r5');
  escalateLatest(email);
  await page.goto(RESULTS);
  await expect(page.getByRole('heading', { name: 'Support is available right now' })).toBeVisible();
  await expect(page.locator('a[href^="tel:"]').first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open the conversation' })).toBeVisible();
  await expect(page.getByText('Doing well')).toHaveCount(0);
  const notice = await page
    .getByRole('heading', { name: 'Support is available right now' })
    .boundingBox();
  const latest = await page.getByRole('heading', { name: /^Your latest check-in/ }).boundingBox();
  expect(notice!.y).toBeLessThan(latest!.y);
  await noHorizontalScroll(page);
});

test('R6 due state after aging the assessment through the profile database', async ({ page }) => {
  const email = await sit(page, 'r6');
  await page.goto('/account/preferences');
  await expect(page.getByText(/^Your next check-in is suggested for/)).toBeVisible();
  ageAssessments(email, 60);
  await page.reload();
  await expect(page.getByText(/^It is time for your next check-in/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Start now' })).toBeVisible();
  await noHorizontalScroll(page);
});

test('R7 R8 consent opt-in, a sitting contributes, withdrawal stops it, a failing PUT reverts the toggle', async ({
  page,
}) => {
  await registerAndSignIn(page, 'r7', '/account/preferences');
  await expect(page.getByText('Sharing is off.')).toBeVisible();
  await page.getByRole('button', { name: 'Read and turn on' }).click();
  const dialog = page.getByRole('dialog', { name: 'Before you share your answers' });
  await expect(dialog.getByText('without your account id')).toBeVisible();
  const turnOn = dialog.getByRole('button', { name: 'Turn on sharing' });
  await expect(turnOn).toBeDisabled();
  await dialog.getByRole('checkbox').check();
  await turnOn.click();
  await expect(page.getByText('Sharing is on.')).toBeVisible();

  await page.goto('/assessment');
  await chooseMode(page, 'Keep it simple');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await answerUntil(page, 'varied');
  const sent = page.waitForResponse(
    (r) => r.url().includes('/calibration/contributions') && r.ok(),
  );
  await page.getByRole('button', { name: 'See my results' }).click();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  await sent;

  await page.goto('/account/preferences');
  const saved = page.waitForResponse(
    (r) => r.url().includes('/calibration/consent') && r.request().method() === 'PUT',
  );
  await page.getByRole('button', { name: 'Turn off sharing' }).click();
  await saved;
  await expect(page.getByText('Sharing is off.')).toBeVisible();
  await page.route('**/v1/profile/calibration/consent', (route) =>
    route.request().method() === 'PUT'
      ? route.fulfill({
          status: 500,
          contentType: 'application/problem+json',
          body: JSON.stringify({ type: 'about:blank', title: 'x', status: 500, code: 'server' }),
        })
      : route.continue(),
  );
  await page.getByRole('button', { name: 'Read and turn on' }).click();
  const again = page.getByRole('dialog');
  await again.getByRole('checkbox').check();
  await again.getByRole('button', { name: 'Turn on sharing' }).click();
  await expect(page.getByText(/could not change this setting/)).toBeVisible();
  await expect(page.getByText('Sharing is off.')).toBeVisible();
});

test('R9 R10 expiry detour and Bangla render without horizontal scroll at 360', async ({
  page,
}) => {
  const email = await sit(page, 'r9');
  await page.goto('/bn' + RESULTS);
  await expect(page.getByRole('heading', { name: 'আপনার ফলাফল' })).toBeVisible();
  await noHorizontalScroll(page);
  await page.setViewportSize({ width: 360, height: 740 });
  await noHorizontalScroll(page);
  revokeSessions(email);
  await page.reload({ waitUntil: 'commit' });
  await expect(page).toHaveURL(/sign-in\?next=/);
});

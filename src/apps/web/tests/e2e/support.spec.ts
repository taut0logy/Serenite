import { expect, test, type Page } from '@playwright/test';
import { answerUntil, noHorizontalScroll } from './support/assessment';
import { revokeSessions } from './support/db';
import { PASSWORD, registerAndSignIn, submitSignIn } from './support/flows';
import { chooseMode } from './support/vault';
import { clearThreads, openThread, rename, responder, send, threadStatus } from './support/support';

const POLL = { timeout: 30_000 };
const conversation = (page: Page) => page.getByRole('region', { name: 'Your conversation' });
const claim = (page: Page) => page.getByRole('button', { name: 'Pick up this conversation' });

test.beforeEach(() => clearThreads());

test('G19 results link leads to /support; G15 thread appears within the poll', async ({ page }) => {
  await registerAndSignIn(page, 'g15', '/support');
  await expect(page.getByRole('heading', { name: 'No conversation yet' })).toBeVisible();
  await page.goto('/support?setup=1');
  await expect(
    page.getByRole('heading', { name: 'Your conversation is being set up' }),
  ).toBeVisible();
  await expect(page.locator('a[href^="tel:"]').first()).toBeVisible();
  await noHorizontalScroll(page);

  await page.goto('/assessment');
  await chooseMode(page, 'Keep it simple');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await answerUntil(page, 'last');
  await page.getByRole('button', { name: /^(See my results|Try again)$/ }).click();
  await page
    .getByRole('button', { name: 'I have seen this, continue' })
    .click({ timeout: 3_000 })
    .catch(() => {});
  await page.getByRole('link', { name: 'See your results' }).click();
  await expect(page.getByText(/private one-to-one conversation/)).toBeVisible();
  await page.getByRole('link', { name: 'Open the conversation' }).click();
  await expect(page).toHaveURL(/\/support\?setup=1$/);
  await expect(conversation(page)).toBeVisible(POLL);
  await expect(page.getByText(/not an emergency service/)).toBeVisible();
  await expect(page.getByText(/can read this conversation/)).toBeVisible();
  await noHorizontalScroll(page);
});

test('G16 member sends, responder claims and replies, member sees the reply after a poll', async ({
  page,
  browser,
  baseURL,
}) => {
  const email = await registerAndSignIn(page, 'g16', '/support');
  const id = openThread(email);
  await page.goto('/support');
  const resources = page.getByRole('heading', { name: /talk to someone right now/ });
  await expect(resources).toBeVisible();
  const box = await resources.boundingBox();
  expect((await conversation(page).boundingBox())!.y).toBeGreaterThan(box!.y);

  await send(page, 'Hello\nsecond line <b>not bold</b>');
  const mine = page.getByRole('log').getByText('second line', { exact: false });
  await expect(mine).toHaveText('Hello\nsecond line <b>not bold</b>');
  await expect(page.getByLabel('Your message')).toHaveValue('');

  const staff = await responder(browser, baseURL, 'Rina');
  await staff.page.goto('/support/queue');
  await expect(staff.page.locator(`a[href$="/support/queue/${id}"]`)).toBeVisible();
  await staff.page.goto(`/support/queue/${id}`);
  await expect(staff.page.getByText('<b>not bold</b>', { exact: false })).toBeVisible();
  await claim(staff.page).click();
  await send(staff.page, 'We are here with you.');
  await expect(staff.page.getByRole('log').getByText('We are here with you.')).toBeVisible();

  await expect(page.getByText('We are here with you.')).toBeVisible(POLL);
  await expect(page.getByText(/Rina from the support team/).first()).toBeVisible();
  await noHorizontalScroll(page);
  await staff.context.close();
});

test('G18 two responders claim at once in two contexts: one wins, the other sees the message', async ({
  page,
  browser,
  baseURL,
}) => {
  const email = await registerAndSignIn(page, 'g18', '/support');
  const id = openThread(email);
  const a = await responder(browser, baseURL, 'Asha');
  const b = await responder(browser, baseURL, 'Bilal');
  for (const { page: p } of [a, b]) {
    await p.goto(`/support/queue/${id}`);
    await expect(claim(p)).toBeVisible();
  }
  await Promise.all([claim(a.page).click(), claim(b.page).click()]);
  const taken = (p: Page) => p.getByText('Someone else picked this up just now.');
  await expect
    .poll(
      async () => Number(await taken(a.page).isVisible()) + Number(await taken(b.page).isVisible()),
    )
    .toBe(1);
  const [winner, loser] = (await taken(a.page).isVisible()) ? [b.page, a.page] : [a.page, b.page];
  await expect(winner.getByLabel('Your message')).toBeVisible();
  await expect(
    loser.getByText(/can read it but not reply|You can read it but not reply/),
  ).toBeVisible();
  await expect(loser.getByLabel('Your message')).toHaveCount(0);
  await a.context.close();
  await b.context.close();
});

test('G17 closed thread is read-only; G18 plain user on the queue sees not-available', async ({
  page,
  browser,
  baseURL,
}) => {
  const email = await registerAndSignIn(page, 'g17', '/support');
  const id = openThread(email);
  const staff = await responder(browser, baseURL, 'Rina');
  await staff.page.goto(`/support/queue/${id}`);
  await claim(staff.page).click();
  await send(staff.page, 'Take your time.');
  await staff.page.getByRole('button', { name: 'Close conversation' }).click();
  await staff.page.getByRole('dialog').getByRole('button', { name: 'Close conversation' }).click();
  await expect.poll(() => threadStatus(id)).toBe('closed');
  await expect(staff.page.getByText('This conversation is closed.')).toBeVisible();
  await expect(staff.page.getByLabel('Your message')).toHaveCount(0);
  await expect(staff.page.getByRole('link', { name: 'Queue' }).first()).toBeAttached();

  await page.goto('/support');
  await expect(page.getByText(/This conversation is closed/)).toBeVisible();
  await expect(page.getByText('Take your time.')).toBeVisible();
  await expect(page.getByLabel('Your message')).toHaveCount(0);
  await expect(page.locator('a[href^="tel:"]').first()).toBeVisible();

  await page.goto('/support/queue');
  await expect(page.getByRole('heading', { name: 'Not available' })).toBeVisible();
  await expect(page).toHaveURL(/\/support\/queue$/);
  await expect(page.getByRole('link', { name: 'Queue' })).toHaveCount(0);
  await staff.context.close();
});

test('G16 failed send keeps the text and retry sends once', async ({ page }) => {
  const email = await registerAndSignIn(page, 'g16f', '/support');
  openThread(email);
  await page.goto('/support');
  await expect(conversation(page)).toBeVisible();
  const posts: string[] = [];
  await page.route('**/v1/groups/support/threads/*/messages', (route) => {
    posts.push(route.request().headers()['idempotency-key'] ?? '');
    return posts.length === 1
      ? route.fulfill({
          status: 503,
          contentType: 'application/problem+json',
          body: '{"code":"x"}',
        })
      : route.continue();
  });
  await send(page, 'Please keep this');
  await expect(page.getByText(/was not sent/)).toBeVisible();
  await expect(page.getByLabel('Your message')).toHaveValue('Please keep this');
  await page.getByRole('button', { name: 'Try sending again' }).click();
  await expect(page.getByLabel('Your message')).toHaveValue('');
  await expect(page.getByRole('log').getByText('Please keep this')).toHaveCount(1);
  expect(posts).toHaveLength(2);
  expect(posts[1]).not.toBe(posts[0]);
});

test('G20 expiry detour returns to /support; Bangla at 360, resources visible without horizontal scroll', async ({
  page,
}) => {
  const email = await registerAndSignIn(page, 'g20', '/support');
  const id = openThread(email);
  rename(email, 'Mina');
  await page.goto('/support');
  await expect(conversation(page)).toBeVisible();
  await page.getByLabel('Your message').fill('Unsent words');
  revokeSessions(email);
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fsupport.*expired=1/);
  await submitSignIn(page, email, PASSWORD);
  await page.waitForURL(/\/support$/);
  await expect(page.getByText(/was not kept/)).toBeVisible(POLL);
  await expect(page.getByLabel('Your message')).toHaveValue('');

  await page.getByLabel('Your message').fill('Typed before the poll found the session gone');
  await page.route('**/v1/groups/support/me*', (route) =>
    route.fulfill({
      status: 401,
      contentType: 'application/problem+json',
      body: '{"code":"auth.expired"}',
    }),
  );
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fsupport.*expired=1/, POLL);
  await page.unroute('**/v1/groups/support/me*');
  await submitSignIn(page, email, PASSWORD);
  await page.waitForURL(/\/support$/);
  await expect(page.getByText(/was not kept/)).toBeVisible(POLL);

  await send(page, 'x'.repeat(300));
  await expect(page.getByRole('log').getByText('x'.repeat(300))).toBeVisible();
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/bn/support');
  await expect(page.getByRole('heading', { name: 'সহায়তা কথোপকথন' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'আপনার কথোপকথন' })).toBeVisible(POLL);
  await expect(page.locator('a[href^="tel:"]').first()).toBeVisible();
  await noHorizontalScroll(page);
  expect(threadStatus(id)).toBe('open');
});

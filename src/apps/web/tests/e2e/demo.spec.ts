import { expect, test } from '@playwright/test';
import { adminNav } from './support/admin';
import { answerUntil } from './support/assessment';
import { REPLY } from './support/companion';
import { enableTwoFactor, signIn, signOut } from './support/flows';
import { admit, closeOpened, enterAs, inRoom, pressJoin, receivesMedia } from './support/meeting';
import { totp } from './support/totp';
import { chooseMode } from './support/vault';

// The "Try it" tour of README.md on the stack that demo.sh or demo.ps1 started.
const password = process.env['DEMO_PASSWORD'] ?? '';
const group = new URL(process.env['DEMO_GROUP'] ?? 'http://127.0.0.1').pathname;

test.skip(!password, 'needs the demo accounts');
test.describe.configure({ timeout: 300_000 });
test.afterEach(closeOpened);

test('member checks in, joins the open group and meets the facilitator by video', async ({
  browser,
  baseURL,
}) => {
  const member = await enterAs(browser, baseURL, 'member@demo.test', '/assessment', { password });
  await chooseMode(member, 'Keep it simple');
  await member.getByRole('button', { name: 'Start', exact: true }).click();
  await answerUntil(member, 'first');
  await member.getByRole('button', { name: 'See my results' }).click();
  await member.getByRole('link', { name: 'See your results' }).click();
  await expect(member.getByRole('heading', { name: /^Your latest check-in/ })).toBeVisible();

  await member.goto(group);
  await member.getByRole('button', { name: 'Join this group' }).click();
  await member.getByRole('dialog').getByRole('button', { name: 'Join group' }).click();
  await member.getByRole('link', { name: 'Join session' }).click();
  await pressJoin(member);

  const facilitator = await enterAs(browser, baseURL, 'facilitator@demo.test', group, { password });
  await facilitator.getByRole('link', { name: 'Join session' }).click();
  await pressJoin(facilitator);
  await admit(facilitator);
  await expect(inRoom(member)).toBeVisible();
  await receivesMedia(member);
  await receivesMedia(facilitator);

  await member.goto('/diary');
  await member.getByLabel('Write here').first().fill('A calm day. I slept well.');
  await member.getByRole('button', { name: 'Save', exact: true }).first().click();
  await expect(member.getByText('Summary', { exact: true })).toBeVisible();

  await member.goto('/companion');
  await member.getByRole('radio', { name: /^Female/ }).check({ force: true });
  await member.getByRole('button', { name: 'Start', exact: true }).click();
  await member.getByLabel('Your message').fill('Hello');
  await member.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(member.getByRole('log').getByText(REPLY)).toBeVisible();
});

test('admin turns on two-factor sign-in and opens the console', async ({ page }) => {
  await signIn(page, 'admin@demo.test', '/account/profile', password);
  await page.waitForURL('**/account/profile');
  const { secret } = await enableTwoFactor(page, password);
  await signOut(page);
  await signIn(page, 'admin@demo.test', '/admin', password);
  await expect(page).toHaveURL(/two-factor/);
  await page.locator('input[name=code]').fill(totp(secret));
  await page.getByRole('button', { name: 'Verify', exact: true }).click();
  await expect(adminNav(page)).toBeVisible();
});

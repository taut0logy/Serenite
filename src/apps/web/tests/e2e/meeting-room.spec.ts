import { expect, test, type Page } from '@playwright/test';
import { answerUntil, crisisPanel, noHorizontalScroll } from './support/assessment';
import { bearer } from './support/groups';
import {
  bothInRoom,
  closeOpened,
  enterAs,
  inRoom,
  pressJoin,
  receivesMedia,
  waitingTitle,
} from './support/meeting';
import { chooseMode } from './support/vault';

test.describe.configure({ timeout: 240_000 });
test.afterEach(closeOpened);

const banner = (page: Page) => page.getByText('Your connection dropped. Reconnecting you now.');
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const sheet = (page: Page) => page.getByRole('dialog');

async function send(page: Page, text: string) {
  await button(page, /^Open chat/).click();
  await sheet(page).getByLabel('Message').fill(text);
  await sheet(page).getByRole('button', { name: 'Send' }).click();
}

test('M16 offline for 5 s then back: banner, same room, media flows again', async ({
  browser,
  baseURL,
}) => {
  const { facilitator, member } = await bothInRoom(browser, baseURL);
  await receivesMedia(member);
  await member.context().setOffline(true);
  await expect(banner(member)).toBeVisible();
  await member.waitForTimeout(5000);
  await member.context().setOffline(false);
  await expect(banner(member)).toBeHidden({ timeout: 40_000 });
  await expect(inRoom(member)).toBeVisible();
  await expect(waitingTitle(member)).toHaveCount(0);
  await receivesMedia(member);
  await receivesMedia(facilitator);
});

test('M17 reload resumes without the waiting room; a second tab replaces the first', async ({
  browser,
  baseURL,
}) => {
  const { s, member } = await bothInRoom(browser, baseURL);
  await member.reload();
  await expect(inRoom(member)).toBeVisible();
  await expect(waitingTitle(member)).toHaveCount(0);
  await receivesMedia(member);

  const other = await member.context().newPage();
  await other.goto(s.path);
  await pressJoin(other);
  await expect(inRoom(other).or(waitingTitle(other)).first()).toBeVisible();
  await expect(
    member.getByRole('heading', { name: 'You joined from somewhere else' }),
  ).toBeVisible();
  await button(member, 'Use here').click();
  await expect(inRoom(member).or(waitingTitle(member)).first()).toBeVisible();
  await expect(
    other.getByRole('heading', { name: 'You joined from somewhere else' }),
  ).toBeVisible();
});

test('M19 chat both ways; facilitator turns chat off; composer disabled with the reason', async ({
  browser,
  baseURL,
}) => {
  const { facilitator, member } = await bothInRoom(browser, baseURL);
  await send(member, 'hello <b>there</b>\nsecond line');
  await expect(sheet(member).getByText('Chat is not saved.')).toBeVisible();
  const mine = sheet(member).getByRole('log').getByText('hello <b>there</b>');
  await expect(mine).toBeVisible();
  expect(await mine.innerText()).toBe('hello <b>there</b>\nsecond line');
  await expect(sheet(member).locator('b')).toHaveCount(0);
  await member.keyboard.press('Escape');

  await expect(button(facilitator, 'Open chat, 1 unread message')).toBeVisible();
  await button(facilitator, /^Open chat/).click();
  await expect(sheet(facilitator).getByRole('log').getByText('hello <b>there</b>')).toBeVisible();
  await sheet(facilitator).getByLabel('Message').fill('welcome');
  await sheet(facilitator).getByRole('button', { name: 'Send' }).click();
  await expect(button(member, /^Open chat, 1 unread/)).toBeVisible();
  await button(member, /^Open chat/).click();
  await expect(sheet(member).getByText('welcome')).toBeVisible();
  await member.keyboard.press('Escape');

  await sheet(facilitator).getByRole('button', { name: 'Turn chat off' }).click();
  await facilitator.keyboard.press('Escape');
  await button(member, /^Open chat/).click();
  await expect(sheet(member).getByText('The facilitator turned chat off.')).toBeVisible();
  await expect(sheet(member).getByLabel('Message')).toBeDisabled();
  await expect(sheet(member).getByRole('button', { name: 'Send' })).toBeDisabled();
});

test('M20 facilitator poll, member votes and changes, counts shown after close', async ({
  browser,
  baseURL,
}) => {
  const { facilitator, member } = await bothInRoom(browser, baseURL);
  await button(facilitator, 'Start a poll').click();
  await sheet(facilitator).getByLabel('Question').fill('Shall we stretch?');
  await sheet(facilitator).getByLabel('Answer 1').fill('Yes');
  await sheet(facilitator).getByLabel('Answer 2').fill('No');
  await button(facilitator, 'Start poll').click();
  await expect(button(facilitator, 'Start a poll')).toBeDisabled();

  await expect(member.getByText('Shall we stretch?')).toBeVisible();
  await button(member, 'Yes').click();
  await expect(button(member, 'Yes')).toHaveAttribute('aria-pressed', 'true');
  await button(member, 'No').click();
  await expect(button(member, 'No')).toHaveAttribute('aria-pressed', 'true');
  await expect(member.getByLabel(/vote/)).toHaveCount(0);

  await button(facilitator, 'Close poll').click();
  await expect(member.getByText('Closed', { exact: true })).toBeVisible();
  await expect(member.getByLabel('1 vote')).toBeVisible();
  await expect(member.getByLabel('0 votes')).toBeVisible();
  await expect(button(member, 'No')).toBeDisabled();
  await expect(button(facilitator, 'Start a poll')).toBeEnabled();
});

test('M21 raised hand shows in the tile and the participants panel', async ({
  browser,
  baseURL,
}) => {
  const { facilitator, member } = await bothInRoom(browser, baseURL);
  await button(member, 'Raise your hand').click();
  await expect(facilitator.getByLabel('Hand raised')).toBeVisible();
  await button(facilitator, 'Show participants').click();
  await expect(sheet(facilitator).getByLabel('Hand raised')).toBeVisible();
  await facilitator.keyboard.press('Escape');
  await button(member, 'Send a reaction').click();
  await member.getByRole('menuitem', { name: 'clap' }).click();
  await expect(facilitator.getByText(/sent a clap/)).toBeAttached();
});

test('M22 facilitator mutes the member mic, asks to unmute, then removes', async ({
  browser,
  baseURL,
}) => {
  const { facilitator, member } = await bothInRoom(browser, baseURL);
  await button(facilitator, 'Show participants').click();
  await button(facilitator, /^Actions for /).click();
  await facilitator.getByRole('menuitem', { name: 'Turn microphone off' }).click();
  await expect(member.getByText(/turned your microphone off/)).toBeVisible();
  await expect(button(member, 'Turn microphone on')).toBeVisible();
  await expect(sheet(facilitator).getByLabel('Microphone off', { exact: true })).toBeVisible();
  await facilitator.keyboard.press('Escape');
  await expect(facilitator.getByLabel('Microphone off', { exact: true })).toBeVisible();

  await button(facilitator, 'Show participants').click();
  await button(facilitator, /^Actions for /).click();
  await facilitator.getByRole('menuitem', { name: 'Ask to unmute' }).click();
  await expect(member.getByText(/asked you to unmute/)).toBeVisible();
  await member.getByRole('button', { name: 'Unmute', exact: true }).click();
  await expect(button(member, 'Turn microphone off')).toBeVisible();

  await button(facilitator, /^Actions for /).click();
  await facilitator.getByRole('menuitem', { name: 'Remove from session' }).click();
  await facilitator
    .getByRole('alertdialog')
    .or(facilitator.getByRole('dialog'))
    .last()
    .getByRole('button', { name: 'Remove', exact: true })
    .click();
  await expect(
    member.getByRole('heading', { name: 'You are no longer in this session' }),
  ).toBeVisible();
});

test('exit-adjacent: member removed from the group mid-meeting sees membership_ended', async ({
  browser,
  baseURL,
}) => {
  const { s, member } = await bothInRoom(browser, baseURL);
  const res = await member.request.delete(`/v1/groups/${s.groupId}/members/me`, {
    headers: { authorization: `Bearer ${await bearer(member)}` },
  });
  expect(res.status()).toBe(204);
  await expect(
    member.getByRole('heading', { name: 'You are no longer in this group' }),
  ).toBeVisible({ timeout: 40_000 });
});

test('paused mid-meeting: a check-in with last-option answers elsewhere removes the member with the paused notice', async ({
  browser,
  baseURL,
}) => {
  const { s, member } = await bothInRoom(browser, baseURL);
  const elsewhere = await enterAs(browser, baseURL, s.member, '/assessment');
  await chooseMode(elsewhere, 'Keep it simple');
  await elsewhere.getByRole('button', { name: 'Start a new check-in' }).click();
  await answerUntil(elsewhere, 'last', 'crisis');
  await expect(crisisPanel(elsewhere)).toBeVisible();
  await elsewhere.getByRole('button', { name: 'I have seen this, continue' }).click();
  await answerUntil(elsewhere, 'last');
  await elsewhere.getByRole('button', { name: /^(See my results|Try again)$/ }).click();
  await expect(
    member.getByRole('heading', { name: 'Group sessions are paused for you' }),
  ).toBeVisible({ timeout: 60_000 });
});

test('Bangla at 360: chat drawer and participants panel without horizontal scroll', async ({
  browser,
  baseURL,
}) => {
  const { s, facilitator, member } = await bothInRoom(browser, baseURL);
  await member.goto(`/bn${s.path}`);
  await member.setViewportSize({ width: 360, height: 740 });
  await expect(button(member, 'বেরিয়ে যান')).toBeVisible();
  await send(facilitator, 'x'.repeat(300));
  await button(member, /^চ্যাট খুলুন/).click();
  await expect(sheet(member).getByText('x'.repeat(300))).toBeVisible();
  await noHorizontalScroll(member);
  expect(await sheet(member).evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(
    0,
  );
  await member.keyboard.press('Escape');
  await button(member, 'অংশগ্রহণকারীদের দেখুন').click();
  await expect(sheet(member).getByText('(আপনি)')).toBeVisible();
  await noHorizontalScroll(member);
  expect(await sheet(member).evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(
    0,
  );
});

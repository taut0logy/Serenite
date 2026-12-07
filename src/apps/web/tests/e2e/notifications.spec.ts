import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { answerUntil, noHorizontalScroll } from './support/assessment';
import { query, sql } from './support/db';
import { registerAndSignIn } from './support/flows';
import { userIdOf } from './support/group-admin';
import { claimAsResponder, notifyItems } from './support/groups';
import { closeOpened, enterAs, facilitatorJoins, setup } from './support/meeting';
import { responder, send } from './support/support';
import { chooseMode } from './support/vault';

test.describe.configure({ timeout: 240_000 });

const LIVE = { timeout: 20_000 };
const bell = (page: Page) => page.getByRole('link', { name: /^Notifications/ });
const threadOf = (email: string) =>
  query(
    'groups',
    `select id from support_thread where member_id =
       '${query('auth', `select id from "user" where email = '${email}'`)}'`,
  );

async function escalateBySitting(page: Page) {
  await page.goto('/assessment');
  await chooseMode(page, 'Keep it simple');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await answerUntil(page, 'last');
  await page.getByRole('button', { name: /^(See my results|Try again)$/ }).click();
}

test.describe('support notifications', () => {
  test.describe.configure({ mode: 'serial' });
  let staff: Awaited<ReturnType<typeof responder>>;
  let memberContext: BrowserContext;
  let member: Page;
  let threadId: string;

  test.afterAll(async () => {
    await staff?.context.close();
    await memberContext?.close();
  });

  test('N1 N3 N6 escalated member: responder bell rises live and the toast opens the queue thread', async ({
    browser,
    baseURL,
  }) => {
    staff = await responder(browser, baseURL, 'Rita');
    await staff.page.goto('/support/queue');
    await expect(bell(staff.page)).toHaveAccessibleName('Notifications');

    memberContext = await browser.newContext({ ...(baseURL && { baseURL }) });
    member = await memberContext.newPage();
    const email = await registerAndSignIn(member, 'n1', '/assessment');
    await escalateBySitting(member);

    await expect(bell(staff.page)).toHaveAccessibleName(/^Notifications, \d+ unread$/, LIVE);
    await expect(staff.page.getByText('Someone is waiting in the support queue.')).toBeVisible();
    threadId = threadOf(email);
    await staff.page.getByRole('button', { name: 'Open', exact: true }).first().click();
    await expect(staff.page).toHaveURL(new RegExp(`/support/queue/${threadId}$`));

    await member.goto('/support');
    await expect(member.getByRole('region', { name: 'Your conversation' })).toBeVisible(LIVE);
  });

  test('N6 responder claims: the member support page shows the claimed state without waiting for polling', async () => {
    await claimAsResponder(staff.page, threadId);
    await expect(member.getByText(/Rita from the support team has picked up/)).toBeVisible({
      timeout: 5_000,
    });
  });

  test('N2 inbox: item opens its target and is marked read; mark all read clears the bell', async () => {
    await staff.page.goto('/notifications');
    await expect(staff.page.getByRole('heading', { name: 'Notifications' })).toBeVisible();
    await send(member, 'Hello from the member');
    const first = staff.page.getByRole('main').getByRole('listitem').first();
    await expect(first).toContainText('There is a new message in a support conversation.', LIVE);
    await expect(first).toContainText('Unread');

    await first.getByRole('link').click();
    await expect(staff.page).toHaveURL(new RegExp(`/support/queue/${threadId}$`));
    await expect
      .poll(
        async () =>
          (await notifyItems(staff.page)).find((i) => i.kind === 'support_message')?.readAt,
      )
      .not.toBeNull();

    await staff.page.goto('/notifications');
    await expect(bell(staff.page)).toHaveAccessibleName('Notifications, 1 unread');
    await staff.page.getByRole('button', { name: 'Mark all as read' }).click();
    await expect(bell(staff.page)).toHaveAccessibleName('Notifications');
    expect((await notifyItems(staff.page)).every((i) => i.readAt !== null)).toBe(true);
  });

  test('N4 offline 5 s then back: reconnects and the count is refetched', async () => {
    await staff.page.goto('/account');
    await expect(bell(staff.page)).toHaveAccessibleName('Notifications');
    await staff.context.setOffline(true);
    await send(member, 'Anyone there?');
    await staff.page.waitForTimeout(5_000);
    await expect(bell(staff.page)).toHaveAccessibleName('Notifications');

    await staff.context.setOffline(false);
    await expect(bell(staff.page)).toHaveAccessibleName('Notifications, 1 unread', LIVE);
  });

  test('N8 Bangla at 320 px has no sideways scroll on the inbox', async () => {
    await staff.page.setViewportSize({ width: 320, height: 740 });
    await staff.page.goto('/bn/notifications');
    await expect(staff.page.getByRole('heading', { name: 'বিজ্ঞপ্তি' })).toBeVisible();
    await expect(staff.page.getByRole('main').getByRole('listitem').first()).toBeVisible(LIVE);
    await noHorizontalScroll(staff.page);
  });
});

test('N8 signed out: no bell, and /notifications does the A1 detour', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Sign in' }).first()).toBeVisible();
  await expect(bell(page)).toHaveCount(0);
  await page.goto('/notifications');
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fnotifications/);
});

test.describe('live session', () => {
  test.afterEach(closeOpened);

  test('N5 facilitator starts a session: the member group page shows it live without reload', async ({
    browser,
    baseURL,
  }) => {
    const s = await setup(browser, baseURL);
    // Members are inserted by SQL, so notify never saw a join event.
    sql(
      'notify',
      `insert into group_member (group_id, user_id, role, version)
       values ('${s.groupId}', '${userIdOf(s.member)}', 'member', 1)`,
    );
    const page = await enterAs(browser, baseURL, s.member, `/groups/${s.groupId}`);
    await expect(page.getByRole('link', { name: 'Join session' })).toBeVisible();
    await expect(page.getByText('Live', { exact: true })).toHaveCount(0);

    await facilitatorJoins(browser, baseURL, s.facilitator, s.path);
    await expect(page.getByText('Live', { exact: true })).toBeVisible(LIVE);
  });
});

import { expect, test, type Browser, type Page } from '@playwright/test';
import { noHorizontalScroll } from './support/assessment';
import { newAdmin, openSession } from './support/group-admin';
import { setLatestEligibility } from './support/groups';
import {
  closeOpened,
  enterAs,
  pressJoin,
  receivesMedia,
  removeOtherPeer,
  sessionPath,
  withAssessment,
} from './support/meeting';

test.describe.configure({ timeout: 180_000 });
test.afterEach(closeOpened);

async function setup(browser: Browser, baseURL: string | undefined, escalated = false) {
  const admin = await newAdmin(browser, baseURL);
  const session = await openSession(browser, baseURL, admin.page, { capacity: 3 });
  const member = session.members[0]!;
  for (const email of session.members) withAssessment(email, escalated && email === member);
  return {
    ...session,
    member,
    facilitator: session.facilitator!,
    path: sessionPath(session.groupId, session.occurrenceId),
  };
}

const inRoom = (page: Page) => page.getByRole('button', { name: 'Leave', exact: true });
const waitingTitle = (page: Page) =>
  page.getByRole('heading', { name: 'Waiting for the facilitator' });

async function facilitatorJoins(
  browser: Browser,
  baseURL: string | undefined,
  email: string,
  path: string,
) {
  const page = await enterAs(browser, baseURL, email, path);
  await pressJoin(page);
  await expect(inRoom(page)).toBeVisible();
  return page;
}

async function memberKnocks(
  browser: Browser,
  baseURL: string | undefined,
  email: string,
  path: string,
) {
  const page = await enterAs(browser, baseURL, email, path);
  await pressJoin(page);
  await expect(waitingTitle(page)).toBeVisible();
  return page;
}

const admit = (facilitator: Page) => facilitator.getByRole('button', { name: /^Admit / }).click();

test("M1 M2 member and facilitator join; facilitator admits; each page receives the other's audio and video", async ({
  browser,
  baseURL,
  page: anon,
}) => {
  const s = await setup(browser, baseURL);

  await anon.goto(s.path);
  await expect(anon).toHaveURL(
    new RegExp(`/sign-in\\?next=${encodeURIComponent(s.path).replace(/\//g, '%2F')}`, 'i'),
  );

  const facilitator = await enterAs(browser, baseURL, s.facilitator, `/groups/${s.groupId}`);
  await facilitator.getByRole('link', { name: 'Join session' }).click();
  await expect(facilitator).toHaveURL(s.path);
  await expect(facilitator.getByText('This session is not recorded.')).toBeVisible();
  await expect(facilitator.getByText(/Others will see you as/)).toBeVisible();
  await expect(facilitator.getByText('Microphone level')).toBeVisible();
  await expect(facilitator.getByLabel('Microphone', { exact: true })).toBeVisible();
  await expect(facilitator.getByLabel('Camera', { exact: true })).toBeVisible();
  await expect(facilitator.getByRole('button', { name: 'Camera on' })).toBeVisible();
  await expect(facilitator.locator('video').first()).toHaveClass(/-scale-x-100/);
  await noHorizontalScroll(facilitator);
  await pressJoin(facilitator);
  await expect(inRoom(facilitator)).toBeVisible();

  const member = await enterAs(browser, baseURL, s.member, `/groups/${s.groupId}`);
  await member.getByRole('link', { name: 'Join session' }).click();
  await pressJoin(member);
  await expect(waitingTitle(member)).toBeVisible();
  await expect(member.locator('video').first()).toBeVisible();
  await noHorizontalScroll(member);

  await expect(facilitator.getByRole('button', { name: /^Admit / })).toBeVisible();
  await admit(facilitator);
  await expect(inRoom(member)).toBeVisible();
  await expect(facilitator.getByRole('button', { name: /^Admit / })).toHaveCount(0);

  await receivesMedia(member);
  await receivesMedia(facilitator);
  await noHorizontalScroll(member);
});

test('M7 M8 facilitator denies, member asks again and is admitted', async ({
  browser,
  baseURL,
}) => {
  const s = await setup(browser, baseURL);
  const facilitator = await facilitatorJoins(browser, baseURL, s.facilitator, s.path);
  const member = await memberKnocks(browser, baseURL, s.member, s.path);

  await facilitator.getByRole('button', { name: /^Deny / }).click();
  await facilitator.getByRole('dialog').getByRole('button', { name: 'Do not let in' }).click();
  await expect(
    member.getByRole('heading', { name: 'You could not be let in this time' }),
  ).toBeVisible();
  await expect(member.getByText('This is not about you.')).toBeVisible();

  await member.getByRole('button', { name: 'Ask again' }).click();
  await expect(waitingTitle(member)).toBeVisible();
  await admit(facilitator);
  await expect(inRoom(member)).toBeVisible();
});

test('M3 denied permission: help shown, member joins listen-only', async ({ browser, baseURL }) => {
  const s = await setup(browser, baseURL);
  const facilitator = await facilitatorJoins(browser, baseURL, s.facilitator, s.path);
  const member = await enterAs(browser, baseURL, s.member, s.path, { deny: true });

  await expect(member.getByText('Allow camera and microphone')).toBeVisible();
  await expect(member.getByRole('button', { name: 'Try again' })).toBeVisible();
  await noHorizontalScroll(member);
  await pressJoin(member);
  await expect(waitingTitle(member)).toBeVisible();
  await admit(facilitator);
  await expect(inRoom(member)).toBeVisible();
  await expect(member.getByRole('button', { name: 'Turn microphone off' })).toBeDisabled();
});

test('M4 escalated member sees the paused notice at Join, not a generic error', async ({
  browser,
  baseURL,
}) => {
  const s = await setup(browser, baseURL, true);
  setLatestEligibility(s.member, { band: 'MILD', escalated: true });
  const member = await enterAs(browser, baseURL, s.member, s.path);
  await pressJoin(member);
  await expect(
    member.getByRole('heading', { name: 'Group sessions are paused for you' }),
  ).toBeVisible();
  await expect(member.getByRole('link', { name: 'Go to support' })).toBeVisible();
  await expect(member.getByText('Something went wrong')).toHaveCount(0);
  await expect(member.getByRole('button', { name: 'Join', exact: true })).toBeEnabled();
});

test('M5 hello answered token_expired once: page re-mints and joins without user action', async ({
  browser,
  baseURL,
}) => {
  const s = await setup(browser, baseURL);
  await facilitatorJoins(browser, baseURL, s.facilitator, s.path);
  const member = await enterAs(browser, baseURL, s.member, s.path);
  let refused = false;
  await member.routeWebSocket(/\/v1\/meet\/ws/, (ws) => {
    if (refused) {
      ws.connectToServer();
      return;
    }
    refused = true;
    ws.onMessage((message) => {
      const { id } = JSON.parse(String(message)) as { id: number };
      ws.send(JSON.stringify({ id, ok: false, error: { code: 'meet.token_expired' } }));
      void ws.close({ code: 4401 });
    });
  });
  let mints = 0;
  member.on('request', (r) => {
    if (r.method() === 'POST' && r.url().includes('/join-token')) mints += 1;
  });
  await pressJoin(member);
  await expect(waitingTitle(member)).toBeVisible();
  expect(mints).toBe(2);
});

test('M11 M12 facilitator ends for everyone: member sees the ended screen; group page shows the session ended', async ({
  browser,
  baseURL,
}) => {
  const s = await setup(browser, baseURL);
  const facilitator = await facilitatorJoins(browser, baseURL, s.facilitator, s.path);
  const member = await memberKnocks(browser, baseURL, s.member, s.path);
  await admit(facilitator);
  await expect(inRoom(member)).toBeVisible();

  await inRoom(facilitator).click();
  await facilitator.getByRole('dialog').getByRole('button', { name: 'End for everyone' }).click();
  await facilitator.getByRole('dialog').getByRole('button', { name: 'End for everyone' }).click();
  await expect(facilitator).toHaveURL(`/groups/${s.groupId}`);

  await expect(member.getByRole('heading', { name: 'This session has ended' })).toBeVisible();
  await expect(member.getByRole('link', { name: 'Go to my groups' })).toBeVisible();
  expect(
    await member.evaluate(() =>
      Object.keys(sessionStorage).filter((k) => k.startsWith('meet.pass.')),
    ),
  ).toEqual([]);

  await expect(async () => {
    await facilitator.reload();
    await expect(facilitator.getByText('This session has ended.')).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 30_000 });
});

test('M13 removed and M15 Bangla at 360 without horizontal scroll in lobby, waiting and room', async ({
  browser,
  baseURL,
}) => {
  const s = await setup(browser, baseURL);
  const facilitator = await facilitatorJoins(browser, baseURL, s.facilitator, s.path);
  const member = await enterAs(browser, baseURL, s.member, s.path);
  await member.goto(`/bn${s.path}`);
  await member.setViewportSize({ width: 360, height: 740 });
  await expect(member.getByText('এই সেশন রেকর্ড করা হয় না।')).toBeVisible();
  await noHorizontalScroll(member);
  await member.getByRole('button', { name: 'যোগ দিন', exact: true }).click();
  await expect(member.getByRole('heading', { name: 'সহায়কের জন্য অপেক্ষা করছেন' })).toBeVisible();
  await noHorizontalScroll(member);
  await admit(facilitator);
  await expect(member.getByRole('button', { name: 'বেরিয়ে যান', exact: true })).toBeVisible();
  await noHorizontalScroll(member);
  const controls = await member.getByRole('button', { name: 'মাইক বন্ধ করুন' }).boundingBox();
  expect(controls!.width).toBeGreaterThanOrEqual(44);
  expect(controls!.height).toBeGreaterThanOrEqual(44);

  await removeOtherPeer(facilitator, s.occurrenceId);
  await expect(member.getByRole('heading', { name: 'আপনি আর এই সেশনে নেই' })).toBeVisible();
  await noHorizontalScroll(member);
});

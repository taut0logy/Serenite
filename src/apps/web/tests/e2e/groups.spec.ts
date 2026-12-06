import { randomUUID } from 'node:crypto';
import { expect, test, type BrowserContext, type Page, type Route } from '@playwright/test';
import { answerUntil, noHorizontalScroll, startSitting } from './support/assessment';
import { query, revokeSessions } from './support/db';
import {
  newEmail,
  registerAndSignIn,
  signIn,
  signUpAndVerify,
  submitSignIn,
} from './support/flows';
import {
  createGroup,
  groupsDb,
  insertSuggestion,
  makeAdmin,
  setLatestEligibility,
} from './support/groups';

const run = randomUUID().slice(0, 6);
const SLOT = {
  cadence: 'weekly',
  weekday: 0,
  time: '20:00',
  durationMinutes: 60,
  timezone: 'Asia/Dhaka',
  anchorDate: '2026-12-06',
};
const body = (name: string, depression: number, capacity = 12) => ({
  name: `E2E ${run} ${name}`,
  description: `A calm place to talk, ${name}.`,
  tags: ['e2e'],
  seed: { depression, anxiety: depression, sleep: depression },
  minBand: 'MINIMAL',
  maxBand: 'MILD',
  capacity,
  schedule: SLOT,
});

type Seeded = { id: string; name: string };
const groups = {} as Record<'a' | 'b' | 'c' | 'd' | 'e', Seeded>;

test.beforeAll(async ({ browser, baseURL }) => {
  test.setTimeout(240_000);
  const context = await browser.newContext({ ...(baseURL && { baseURL }) });
  const page = await context.newPage();
  const email = newEmail('g-admin');
  await signUpAndVerify(page, email);
  makeAdmin(email);
  await signIn(page, email, '/account');
  await page.waitForURL(/\/account$/);
  const specs = {
    a: body('Alpha', 3),
    b: body('Beta', -3),
    c: body('Gamma', 2, 3),
    d: body('Delta', 1, 3),
    e: body('Epsilon', -2),
  };
  for (const [key, spec] of Object.entries(specs)) {
    groups[key as keyof typeof groups] = {
      id: (await createGroup(page, spec)).id,
      name: spec.name,
    };
  }
  for (let i = 0; i < 8; i++) await createGroup(page, body(`Filler ${i}`, i - 4));
  await context.close();
});

test.afterAll(() => {
  groupsDb(`update support_group set status = 'archived' where name like 'E2E ${run} %'`);
});

const userId = (email: string) => query('auth', `select id from "user" where email = '${email}'`);

async function sit(page: Page, tag: string) {
  const email = await startSitting(page, tag);
  await answerUntil(page, 'first');
  await page.getByRole('button', { name: /^(See my results|Try again)$/ }).click();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  return email;
}

const detail = (g: Seeded) => `/groups/${g.id}`;
const heading = (page: Page, name: string, level = 1) =>
  page.getByRole('heading', { name, level, exact: true });

async function joinFromDetail(page: Page, g: Seeded) {
  await page.goto(detail(g));
  await page.getByRole('button', { name: 'Join this group' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('You can leave any time.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Join group' }).click();
}

async function rewriteMine(
  page: Page,
  edit: (json: { memberships: { group: { id: string }; conflictsWith: string[] }[] }) => void,
) {
  await page.route('**/v1/groups/me', async (route: Route) => {
    const response = await route.fetch();
    const json = (await response.json()) as Parameters<typeof edit>[0];
    edit(json);
    await route.fulfill({ response, json });
  });
}

test('G1 shared group link signed out returns to the detail after sign-in', async ({ page }) => {
  const email = newEmail('g1');
  await signUpAndVerify(page, email);
  await page.goto(detail(groups.a));
  await expect(page).toHaveURL(/sign-in\?next=/);
  await submitSignIn(page, email);
  await expect(heading(page, groups.a.name)).toBeVisible();
  await expect(page.getByText('Waiting for a facilitator')).toBeVisible();
  await expect(page.getByText(/of 12 places taken/)).toBeVisible();
  await noHorizontalScroll(page);
  await page.goto('/groups/00000000-0000-4000-8000-000000000000');
  await expect(heading(page, 'We could not find this group')).toBeVisible();
  await page.getByRole('link', { name: 'Browse groups' }).click();
  await expect(page).toHaveURL(/\/groups$/);
});

test('G2 without an assessment: check-in card; join answers assessment_required', async ({
  page,
}) => {
  await registerAndSignIn(page, 'g2', '/groups');
  await expect(heading(page, 'Take the check-in first', 2)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Start the check-in' })).toHaveAttribute(
    'href',
    /assessment/,
  );
  await expect(heading(page, groups.a.name, 3)).toBeVisible();
  await joinFromDetail(page, groups.a);
  await expect(heading(page, 'Take the check-in first', 2)).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await noHorizontalScroll(page);
});

test('G5 browse pagination and retry after a failed page', async ({ page }) => {
  await registerAndSignIn(page, 'g5', '/groups');
  const rows = page.locator('#browse-title ~ ul > li');
  await expect(rows).toHaveCount(10);
  let fail = true;
  let cursorCalls = 0;
  await page.route('**/v1/groups?*cursor=*', async (route) => {
    cursorCalls++;
    if (fail) {
      fail = false;
      return route.fulfill({
        status: 500,
        contentType: 'application/problem+json',
        body: JSON.stringify({ type: 'about:blank', title: 'x', status: 500, code: 'server' }),
      });
    }
    return route.continue();
  });
  const more = page.getByRole('button', { name: 'Show more groups' });
  await more.dblclick();
  await expect(page.getByText(/We could not load more/)).toBeVisible();
  await expect(rows).toHaveCount(10);
  expect(cursorCalls).toBe(1);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect.poll(() => rows.count()).toBeGreaterThan(10);
  await noHorizontalScroll(page);
});

test.describe('member journeys', () => {
  test.describe.configure({ mode: 'serial' });
  let context: BrowserContext;
  let page: Page;
  let email: string;

  test.beforeAll(async ({ browser, baseURL }, info) => {
    test.setTimeout(240_000);
    context = await browser.newContext({
      ...(baseURL && { baseURL }),
      ...(info.project.use.viewport && { viewport: info.project.use.viewport }),
    });
    page = await context.newPage();
    email = await sit(page, 'gm');
  });

  test.afterAll(async () => {
    await context.close();
  });

  test('G4 G7 recommendations with reasons and no digits; join; My groups lists it', async () => {
    await expect(async () => {
      await page.goto('/groups');
      await expect(heading(page, groups.a.name, 3)).toBeVisible({ timeout: 3_000 });
    }).toPass({ timeout: 60_000 });
    const reasons = page.getByText(/^Chosen because of:/).first();
    await expect(reasons).toBeVisible();
    await expect(reasons).not.toHaveText(/\d/);
    await noHorizontalScroll(page);
    await joinFromDetail(page, groups.a);
    await expect(page.getByText('You are a member of this group.')).toBeVisible();
    await page.reload();
    await expect(page.getByText('You are a member of this group.')).toBeVisible();
    await page.goto('/groups/mine');
    await expect(heading(page, groups.a.name, 3)).toBeVisible();
  });

  test('G10 overlap warning names the other group', async () => {
    await joinFromDetail(page, groups.b);
    await expect(page.getByText('You are a member of this group.')).toBeVisible();
    await rewriteMine(page, (json) => {
      for (const m of json.memberships)
        m.conflictsWith = m.group.id === groups.a.id ? [groups.b.id] : [groups.a.id];
    });
    await page.goto('/groups/mine');
    await expect(page.getByRole('note').filter({ hasText: groups.b.name })).toBeVisible();
    await noHorizontalScroll(page);
    await page.unroute('**/v1/groups/me');
  });

  test('G9 leave with confirm, a failed leave keeps the membership, then success', async () => {
    await page.goto('/groups/mine');
    const card = page.locator('[data-slot=card]').filter({ hasText: groups.b.name });
    await card.getByRole('button', { name: 'Leave group' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText(/seat may be taken/)).toBeVisible();
    let fail = true;
    await page.route('**/members/me', (route) => {
      if (!fail) return route.continue();
      fail = false;
      return route.fulfill({
        status: 500,
        contentType: 'application/problem+json',
        body: JSON.stringify({ type: 'about:blank', title: 'x', status: 500, code: 'server' }),
      });
    });
    const confirm = dialog.getByRole('button', { name: 'Leave group' });
    await confirm.dblclick();
    await expect(dialog.getByText(/you are still a member/)).toBeVisible();
    await expect(card).toBeVisible();
    await confirm.click();
    await expect(page.locator('[data-slot=card]').filter({ hasText: groups.b.name })).toHaveCount(
      0,
    );
    await expect(heading(page, groups.a.name, 3)).toBeVisible();
    await page.unroute('**/members/me');
  });

  test('G8 a lost join response retried with the same key adds one membership', async () => {
    await page.goto(detail(groups.c));
    await page.getByRole('button', { name: 'Join this group' }).click();
    let dropped = false;
    await page.route('**/v1/groups/*/members', async (route) => {
      if (dropped || route.request().method() !== 'POST') return route.continue();
      dropped = true;
      await route.fetch();
      return route.abort();
    });
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Join group' }).click();
    await expect(dialog.getByText(/You will not be added twice/)).toBeVisible();
    await dialog.getByRole('button', { name: 'Join group' }).click();
    await expect(page.getByText('You are a member of this group.')).toBeVisible();
    const count = query(
      'groups',
      `select count(*) from membership where user_id = '${userId(email)}' and group_id = '${groups.c.id}' and left_at is null`,
    );
    expect(count).toBe('1');
    await page.unroute('**/v1/groups/*/members');
  });

  test('G12 the last seat taken between viewing and joining shows full with fresh counts', async () => {
    groupsDb(
      `insert into membership (id, group_id, user_id, joined_at)
       select gen_random_uuid(), '${groups.d.id}', 'fake-' || g, now() from generate_series(1, 2) g`,
    );
    await page.goto(detail(groups.d));
    await expect(page.getByText('2 of 3 places taken')).toBeVisible();
    groupsDb(
      `insert into membership (id, group_id, user_id, joined_at)
       values (gen_random_uuid(), '${groups.d.id}', 'fake-3', now())`,
    );
    await page.getByRole('button', { name: 'Join this group' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Join group' }).click();
    await expect(page.getByText(/This group is full right now/)).toBeVisible();
    await expect(page.getByText('3 of 3 places taken')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Browse groups' })).toBeVisible();
  });

  test('G11 a suggestion: accept with leave; a failed dismiss restores the card, then dismiss', async () => {
    insertSuggestion(email, groups.a.id, [{ groupId: groups.e.id, score: 1 }], 'assessment', [
      'depression',
    ]);
    await page.goto('/groups/mine');
    const card = page.locator('section[aria-labelledby=suggestion-title]');
    await expect(card.getByText(groups.e.name)).toBeVisible();
    await card.getByRole('button', { name: 'Choose this group' }).click();
    const dialog = page.getByRole('dialog');
    const leave = dialog.getByRole('checkbox', { name: new RegExp(`Also leave ${groups.a.name}`) });
    await expect(leave).not.toBeChecked();
    await leave.check();
    await dialog.getByRole('button', { name: 'Join this group' }).click();
    await expect(card).toHaveCount(0);
    await expect(heading(page, groups.e.name, 3)).toBeVisible();
    await expect(page.locator('[data-slot=card]').filter({ hasText: groups.a.name })).toHaveCount(
      0,
    );

    insertSuggestion(email, groups.e.id, [{ groupId: groups.a.id, score: 1 }], 'assessment', [
      'sleep',
    ]);
    await page.goto('/groups/mine');
    await expect(card).toBeVisible();
    let fail = true;
    await page.route('**/suggestions/*/dismiss', (route) => {
      if (!fail) return route.continue();
      fail = false;
      return route.fulfill({
        status: 500,
        contentType: 'application/problem+json',
        body: JSON.stringify({ type: 'about:blank', title: 'x', status: 500, code: 'server' }),
      });
    });
    await card.getByRole('button', { name: 'Not now' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Dismiss' }).click();
    await expect(page.getByText(/could not dismiss the suggestion/)).toBeVisible();
    await expect(card).toBeVisible();
    await card.getByRole('button', { name: 'Not now' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Dismiss' }).click();
    await expect(card).toHaveCount(0);
  });

  test('G14 Bangla pages at 360 px without horizontal scroll', async () => {
    await page.setViewportSize({ width: 360, height: 740 });
    for (const path of ['/bn/groups', '/bn/groups/mine', `/bn${detail(groups.a)}`]) {
      await page.goto(path);
      await expect(page.locator('main h1')).toBeVisible();
      await page.waitForLoadState('networkidle');
      await noHorizontalScroll(page);
    }
    await expect(page.getByRole('heading', { name: groups.a.name })).toBeVisible();
  });

  test('G3 exit: an escalated latest assessment refuses the join with the paused notice', async () => {
    setLatestEligibility(email, { band: 'MILD', escalated: true });
    await page.goto(detail(groups.b));
    await page.getByRole('button', { name: 'Join this group' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Join group' }).click();
    const notice = heading(page, 'Group sessions are paused for you', 2);
    await expect(notice).toBeVisible();
    await expect(page.getByRole('button', { name: 'Join this group' })).toHaveCount(0);
    await expect(page.getByText(/group is full/i)).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Go to support' })).toBeVisible();
    await expect(page.locator('a[href^="tel:"]').first()).toBeVisible();
    const top = await notice.boundingBox();
    const title = await heading(page, groups.b.name).boundingBox();
    expect(top!.y).toBeLessThan(title!.y);
    await page.goto('/groups');
    await expect(heading(page, 'Group sessions are paused for you', 2)).toBeVisible();
  });

  test('G13 an expired session on My groups goes to sign-in with next', async () => {
    revokeSessions(email);
    await page.goto('/groups/mine');
    await expect(page).toHaveURL(/sign-in\?next=%2Fgroups%2Fmine/);
  });
});

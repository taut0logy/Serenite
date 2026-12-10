import { randomUUID } from 'node:crypto';
import { expect, type Browser, type Page } from '@playwright/test';
import { adminLogins, bearer, createGroup, grantRole, groupsDb, makeAdmin } from './groups';
import { query } from './db';
import { createUser, enableTwoFactor, signIn, signOut } from './flows';
import { totp } from './totp';

export const SEED = { depression: 0, anxiety: 0, trauma: 0, sleep: 0, social: 0, selfWorth: 0 };

export const groupName = () => `Circle ${randomUUID().slice(0, 6)}`;

export const weekly = (time = '18:30') => ({
  cadence: 'weekly',
  weekday: 4,
  time,
  durationMinutes: 60,
  timezone: 'Asia/Dhaka',
  anchorDate: new Date().toISOString().slice(0, 10),
});

export const newGroup = (adminPage: Page, name: string, extra: object = {}) =>
  createGroup(adminPage, {
    name,
    description: 'Made by an e2e test',
    tags: ['e2e'],
    seed: SEED,
    minBand: 'MINIMAL',
    maxBand: 'MILD',
    capacity: 8,
    ...extra,
  });

export const userIdOf = (email: string) =>
  query('auth', `select id from "user" where email = '${email}'`);

export async function enter(
  browser: Browser,
  baseURL: string | undefined,
  email: string,
  next: string,
) {
  const context = await browser.newContext({ ...(baseURL && { baseURL }) });
  const page = await context.newPage();
  await signIn(page, email, next);
  await page.waitForURL((url) => url.pathname + url.search === next);
  return page;
}

export async function newAdmin(
  browser: Browser,
  baseURL: string | undefined,
  next = '/groups/manage',
) {
  const email = await createUser(browser, baseURL, 'ga');
  makeAdmin(email);
  const page = await enter(browser, baseURL, email, '/account/profile');
  const { secret } = await enableTwoFactor(page);
  await signOut(page);
  await signIn(page, email, next);
  await expect(page).toHaveURL(/two-factor/);
  await page.locator('input[name=code]').fill(totp(secret));
  await page.getByRole('button', { name: 'Verify', exact: true }).click();
  await page.waitForURL((url) => url.pathname + url.search === next);
  adminLogins.set(page, { email, secret });
  return { email, page };
}

// Admins always answer a 2FA challenge after signing in, including after an expiry detour.
export async function passTwoFactor(page: Page) {
  const login = adminLogins.get(page);
  if (!login) throw new Error('no 2FA login recorded for this admin page');
  await expect(page).toHaveURL(/two-factor/);
  await page.locator('input[name=code]').fill(totp(login.secret));
  await page.getByRole('button', { name: 'Verify', exact: true }).click();
}

export async function newFacilitator(browser: Browser, baseURL: string | undefined, admin: Page) {
  const email = await createUser(browser, baseURL, 'gf');
  await grantRole(admin, email, 'facilitator');
  return email;
}

// The groups directory learns the role from an event, so the first tries can be refused.
export async function assignFacilitator(admin: Page, groupId: string, email: string) {
  const headers = { authorization: `Bearer ${await bearer(admin)}` };
  await expect
    .poll(
      async () =>
        (
          await admin.request.put(`/v1/groups/${groupId}/facilitator`, {
            headers,
            data: { userId: userIdOf(email) },
          })
        ).status(),
      { timeout: 30_000 },
    )
    .toBe(200);
}

export const fillMembers = (groupId: string, count: number) => {
  for (let i = 0; i < count; i++)
    groupsDb(
      `insert into membership (id, group_id, user_id, joined_at)
       values (gen_random_uuid(), '${groupId}', 'e2e-member-${randomUUID()}', now())`,
    );
};

export { groupsDb };

export async function openSession(
  browser: Browser,
  baseURL: string | undefined,
  adminPage: Page,
  { capacity = 8, hosted = true }: { capacity?: number; hosted?: boolean } = {},
) {
  const { id: groupId } = await newGroup(adminPage, groupName(), {
    capacity,
    schedule: weekly(),
  });
  const headers = { authorization: `Bearer ${await bearer(adminPage)}` };
  const listed = await adminPage.request.get(`/v1/groups/${groupId}/occurrences?limit=1`, {
    headers,
  });
  const { items } = (await listed.json()) as { items: { id: string }[] };
  const occurrenceId = items[0]!.id;
  const startsAt = new Date(Date.now() + 5 * 60_000);
  const moved = await adminPage.request.patch(`/v1/groups/occurrences/${occurrenceId}`, {
    headers,
    data: { startsAt, endsAt: new Date(startsAt.getTime() + 60 * 60_000) },
  });
  if (!moved.ok()) throw new Error(`move occurrence ${moved.status()}`);
  let facilitator: string | null = null;
  if (hosted) {
    facilitator = await newFacilitator(browser, baseURL, adminPage);
    await assignFacilitator(adminPage, groupId, facilitator);
  }
  const members: string[] = [];
  for (let i = 0; i < capacity - 1; i++) {
    const email = await createUser(browser, baseURL, 'gm');
    groupsDb(
      `insert into membership (id, group_id, user_id, joined_at)
       values (gen_random_uuid(), '${groupId}', '${userIdOf(email)}', now())`,
    );
    members.push(email);
  }
  return { groupId, occurrenceId, facilitator, members };
}

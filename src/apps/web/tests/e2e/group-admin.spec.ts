import { expect, test, type Page } from '@playwright/test';
import { noHorizontalScroll } from './support/assessment';
import { revokeSessions } from './support/db';
import { registerAndSignIn, section, submitSignIn } from './support/flows';
import {
  assignFacilitator,
  enter,
  fillMembers,
  groupName,
  groupsDb,
  newAdmin,
  newFacilitator,
  newGroup,
  userIdOf,
  weekly,
} from './support/group-admin';
import { bearer } from './support/groups';

const sessions = (page: Page) => section(page, 'Upcoming sessions').locator('ul > li');

test('G21 plain user sees not-available; G22 admin creates a group with a weekly schedule; occurrences listed', async ({
  browser,
  baseURL,
  page,
}) => {
  await page.goto('/groups/manage');
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fgroups%2Fmanage/);

  await registerAndSignIn(page, 'g21', '/groups/manage');
  await expect(page.getByRole('heading', { name: 'This page is not available' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Manage groups' })).toHaveCount(0);
  await page.goto('/groups/manage/new');
  await expect(page.getByRole('heading', { name: 'This page is not available' })).toBeVisible();
  await noHorizontalScroll(page);

  const admin = await newAdmin(browser, baseURL);
  const a = admin.page;
  if ((a.viewportSize()?.width ?? 0) >= 1024)
    await expect(a.getByRole('link', { name: 'Manage groups' }).first()).toBeVisible();
  await a.getByRole('link', { name: 'Create a group' }).click();
  await expect(a.getByRole('heading', { name: 'Create a group' })).toBeVisible();
  await expect(a.getByText(/Six numbers describe who the group suits best/)).toBeVisible();

  const name = groupName();
  await a.getByLabel('Name', { exact: true }).fill(name);
  await a.getByLabel('Capacity (3 to 12)').fill('2');
  await a.getByLabel('Mood').fill('5');
  await a.getByLabel('Description').fill('A calm evening circle');
  await a.getByLabel('Tags').fill('sleep, calm');
  await a.getByRole('button', { name: 'Create group' }).click();
  await expect(a.getByText('Capacity is a whole number from 3 to 12.')).toBeVisible();
  await expect(a.getByText('Use a number from -4 to 4.')).toBeVisible();
  await a.getByLabel('Capacity (3 to 12)').fill('8');
  await a.getByLabel('Mood').fill('0');
  await a.getByRole('button', { name: 'Create group' }).dblclick();
  await expect(a.getByRole('heading', { name })).toBeVisible();
  expect(groupsDb(`select count(*) from support_group where name = '${name}'`)).toBe('1');
  await expect(section(a, 'Upcoming sessions').getByText('No upcoming sessions.')).toBeVisible();

  const card = section(a, 'Schedule');
  await card.getByLabel('Day of the week').selectOption('4');
  await card.getByLabel('Start time (Asia/Dhaka)').fill('18:30');
  await card.getByRole('button', { name: 'Save schedule' }).click();
  const dialog = a.getByRole('dialog');
  await expect(
    dialog.getByRole('heading', { name: 'Change all upcoming sessions?' }),
  ).toBeVisible();
  await expect(dialog.getByText(/moved or cancelled one by one/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Replace sessions' }).click();
  await expect(a.getByText('Schedule saved.')).toBeVisible();
  await expect(sessions(a).first()).toContainText(/6:30\s?PM/);
  expect(await sessions(a).count()).toBeGreaterThanOrEqual(7);
  await expect(
    section(a, 'Upcoming sessions').getByText('Times are shown in Asia/Dhaka.'),
  ).toBeVisible();
  await noHorizontalScroll(a);

  await a.goto('/groups/manage');
  await expect(a.getByRole('heading', { name })).toBeVisible();
  await expect(a.getByText(/Next session:/).first()).toBeVisible();
  await noHorizontalScroll(a);
});

test('G23 edit in two tabs: second save shows the conflict dialog', async ({
  browser,
  baseURL,
}) => {
  const { page: a } = await newAdmin(browser, baseURL);
  const name = groupName();
  const { id } = await newGroup(a, name);
  const b = await a.context().newPage();
  for (const p of [a, b]) {
    await p.goto(`/groups/manage/${id}`);
    await expect(p.getByLabel('Name', { exact: true })).toHaveValue(name);
  }
  await a.getByLabel('Name', { exact: true }).fill(`${name} renamed`);
  await a.getByRole('button', { name: 'Save changes' }).click();
  await expect(a.getByText('Group saved.')).toBeVisible();

  await b.getByLabel('Description').fill('Edited in the other tab');
  await b.getByRole('button', { name: 'Save changes' }).click();
  const dialog = b.getByRole('alertdialog');
  await expect(dialog.getByRole('heading', { name: 'This group changed' })).toBeVisible();
  await noHorizontalScroll(b);
  await dialog.getByRole('button', { name: 'Load the latest version' }).click();
  await expect(dialog).toBeHidden();
  await expect(b.getByLabel('Name', { exact: true })).toHaveValue(`${name} renamed`);
  await expect(b.getByLabel('Description')).toHaveValue('Edited in the other tab');
  await b.getByRole('button', { name: 'Save changes' }).click();
  await expect(b.getByText('Group saved.')).toBeVisible();
});

test('G25 G24 assign a granted facilitator; a non-facilitator is refused with the field message', async ({
  browser,
  baseURL,
}) => {
  const { page: a } = await newAdmin(browser, baseURL);
  const { id } = await newGroup(a, groupName());
  const email = await newFacilitator(browser, baseURL, a);
  const userId = userIdOf(email);
  await assignFacilitator(a, id, email);
  await a.request.put(`/v1/groups/${id}/facilitator`, {
    headers: { authorization: `Bearer ${await bearer(a)}` },
    data: { userId: null },
  });

  await a.route('**/v1/groups/facilitators', (route) => route.fulfill({ json: { items: [] } }));
  await a.goto(`/groups/manage/${id}`);
  await expect(a.getByText(/No one has the facilitator role yet/)).toBeVisible();
  await expect(a.getByText(/auth admin API/)).toBeVisible();
  await a.unroute('**/v1/groups/facilitators');

  await a.reload();
  const card = section(a, 'Facilitator');
  await card.getByLabel('Facilitator', { exact: true }).selectOption(userId);
  await card.getByRole('button', { name: 'Assign' }).click();
  await expect(a.getByText('Facilitator updated.')).toBeVisible();
  await expect(card.getByText(/Current facilitator: /)).toBeVisible();

  groupsDb(`update user_directory set roles = '{}' where user_id = '${userId}'`);
  await card.getByLabel('Facilitator', { exact: true }).selectOption(userId);
  await card.getByRole('button', { name: 'Assign' }).click();
  await expect(card.getByRole('alert')).toContainText('does not have the facilitator role');
  await noHorizontalScroll(a);

  fillMembers(id, 4);
  await a.reload();
  const details = section(a, 'Details');
  await details.getByLabel('Capacity (3 to 12)').fill('3');
  await details.getByRole('button', { name: 'Save changes' }).click();
  await expect(details.getByText(/already has more members than this/)).toBeVisible();
});

test('G26 facilitator edits following from an occurrence; earlier rows unchanged', async ({
  browser,
  baseURL,
}) => {
  const { page: admin } = await newAdmin(browser, baseURL);
  const name = groupName();
  const { id } = await newGroup(admin, name, { schedule: weekly() });
  const otherName = groupName();
  await newGroup(admin, otherName, { schedule: weekly() });
  const email = await newFacilitator(browser, baseURL, admin);
  await assignFacilitator(admin, id, email);

  const f = await enter(browser, baseURL, email, '/groups/manage');
  await expect(f.getByRole('heading', { name })).toBeVisible();
  await expect(f.getByRole('heading', { name: otherName })).toHaveCount(0);
  await expect(f.getByRole('link', { name: 'Create a group' })).toHaveCount(0);
  await f.goto('/groups/manage/new');
  await expect(f.getByRole('heading', { name: 'This page is not available' })).toBeVisible();

  await f.goto(`/groups/manage/${id}`);
  await expect(f.getByRole('heading', { name: 'Schedule' })).toBeVisible();
  await expect(f.getByRole('heading', { name: 'Details' })).toHaveCount(0);
  await expect(f.getByRole('heading', { name: 'Facilitator', exact: true })).toHaveCount(0);
  await expect(f.getByRole('button', { name: 'Archive this group' })).toHaveCount(0);
  await expect(sessions(f).nth(3)).toBeVisible();
  const before = await sessions(f).allTextContents();

  await sessions(f).nth(2).getByRole('button', { name: 'Change from here' }).click();
  const card = section(f, 'Schedule');
  await expect(card.getByText(/Changing the schedule from the session on/)).toBeVisible();
  await card.getByLabel('Start time (Asia/Dhaka)').fill('19:00');
  await card.getByRole('button', { name: 'Save schedule' }).click();
  const dialog = f.getByRole('dialog');
  await expect(
    dialog.getByRole('heading', { name: 'Change this and later sessions?' }),
  ).toBeVisible();
  await expect(dialog.getByText(/Earlier sessions stay as they are/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Replace sessions' }).click();
  await expect(f.getByText('Schedule saved.')).toBeVisible();

  await expect(sessions(f).nth(2)).toContainText('Cancelled');
  await expect(sessions(f).nth(3)).toContainText(/7:00\s?PM/);
  const after = await sessions(f).allTextContents();
  expect(after.slice(0, 2)).toEqual(before.slice(0, 2));
  expect(after[2]).not.toEqual(before[2]);
  await noHorizontalScroll(f);
});

test('G27 cancel one occurrence; G28 archive removes the group from /groups', async ({
  browser,
  baseURL,
}) => {
  const { page: a } = await newAdmin(browser, baseURL);
  const name = groupName();
  const { id } = await newGroup(a, name, { schedule: weekly() });
  await a.goto(`/groups/manage/${id}`);
  await expect(sessions(a).nth(2)).toBeVisible();
  const total = await sessions(a).count();

  const first = sessions(a).first();
  await first.getByRole('button', { name: 'Cancel session' }).click();
  await a.getByRole('dialog').getByRole('button', { name: 'Cancel session' }).click();
  await expect(first).toContainText('Cancelled');
  await expect(first.getByRole('button')).toHaveCount(0);

  const second = sessions(a).nth(1);
  await second.getByRole('button', { name: 'Move' }).click();
  const move = a.getByRole('dialog');
  await expect(move.getByText(/new date and time in Asia\/Dhaka/)).toBeVisible();
  await move.getByLabel('Time').fill('20:15');
  await move.getByRole('button', { name: 'Move session' }).click();
  await expect(sessions(a).nth(1)).toContainText(/8:15\s?PM/);

  const third = sessions(a).nth(2);
  await third.getByRole('button', { name: 'Cancel session' }).click();
  groupsDb(
    `update occurrence set starts_at = now() - interval '1 minute', ends_at = now() + interval '59 minutes'
     where id = (select id from occurrence where group_id = '${id}' order by starts_at offset 2 limit 1)`,
  );
  await a.getByRole('dialog').getByRole('button', { name: 'Cancel session' }).click();
  await expect(a.getByText(/already started/)).toBeVisible();
  await expect(a.getByRole('dialog')).toBeHidden();
  // the started row sorts first now; only it and the cancelled one lose their buttons
  await expect(a.getByRole('button', { name: 'Cancel session' })).toHaveCount(total - 2);

  fillMembers(id, 2);
  await a.reload();
  await a.getByRole('button', { name: 'Archive this group' }).click();
  const archive = a.getByRole('dialog');
  await expect(archive.getByText(/2 members are removed/)).toBeVisible();
  await expect(archive.getByText(/All future sessions are cancelled/)).toBeVisible();
  await noHorizontalScroll(a);
  await archive.getByRole('button', { name: 'Archive group' }).click();
  await expect(a).toHaveURL(/\/groups\/manage$/);
  await expect(a.getByRole('heading', { name })).toHaveCount(0);
  const headers = { authorization: `Bearer ${await bearer(a)}` };
  expect((await a.request.get(`/v1/groups/${id}`, { headers })).status()).toBe(404);
  const listed = (await (await a.request.get('/v1/groups?limit=50', { headers })).json()) as {
    items: { id: string }[];
  };
  expect(listed.items.some((g) => g.id === id)).toBe(false);
});

test('G29 expiry detour; Bangla at 360 without horizontal scroll', async ({ browser, baseURL }) => {
  const { page: a, email } = await newAdmin(browser, baseURL);
  const name = groupName();
  const { id } = await newGroup(a, name, { schedule: weekly() });
  const path = `/groups/manage/${id}`;
  await a.goto(path);
  await a.getByLabel('Name', { exact: true }).fill(`${name} again`);
  revokeSessions(email);
  await a.getByRole('button', { name: 'Save changes' }).click();
  await expect(a).toHaveURL(new RegExp(`/sign-in\\?next=${encodeURIComponent(path)}&expired=1`));
  await submitSignIn(a, email);
  await a.waitForURL((url) => url.pathname === path);
  await expect(a.getByRole('heading', { name })).toBeVisible();

  await a.setViewportSize({ width: 320, height: 740 });
  for (const url of ['/bn/groups/manage', '/bn/groups/manage/new', `/bn${path}`]) {
    await a.goto(url);
    await expect(a.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(a.getByRole('status')).toHaveCount(0);
    await noHorizontalScroll(a);
  }
  await a.getByRole('button', { name: 'সরান' }).first().click();
  await expect(a.getByRole('dialog')).toBeVisible();
  await noHorizontalScroll(a);
});

import { expect, test } from '@playwright/test';
import { answerUntil, startSitting } from './support/assessment';
import {
  assignFacilitator,
  groupName,
  groupsDb,
  newAdmin,
  newFacilitator,
  newGroup,
  userIdOf,
  enter,
} from './support/group-admin';
import { createUser } from './support/flows';

test.describe.configure({ timeout: 240_000 });

test('FA1 a facilitator sees a member as bands, and a non-member is not found', async ({
  browser,
  baseURL,
}) => {
  const { page: admin } = await newAdmin(browser, baseURL, '/groups/manage');
  const { id: groupId } = await newGroup(admin, groupName());
  const facilitator = await newFacilitator(browser, baseURL, admin);
  await assignFacilitator(admin, groupId, facilitator);

  const memberContext = await browser.newContext({ ...(baseURL && { baseURL }) });
  const memberPage = await memberContext.newPage();
  const member = await startSitting(memberPage, 'fam');
  await answerUntil(memberPage, 'first');
  await memberPage.getByRole('button', { name: /^(See my results|Try again)$/ }).click();
  await expect(memberPage.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  await memberContext.close();
  groupsDb(
    `insert into membership (id, group_id, user_id, joined_at)
     values (gen_random_uuid(), '${groupId}', '${userIdOf(member)}', now())`,
  );
  const stranger = await createUser(browser, baseURL, 'fas');

  const page = await enter(browser, baseURL, facilitator, `/groups/manage/${groupId}`);
  await page.getByRole('link', { name: 'View check-ins' }).first().click();
  await expect(page.getByRole('heading', { name: 'Member check-ins' })).toBeVisible();
  const rows = page.locator('main ul > li');
  await expect(rows).toHaveCount(1);
  await expect(rows.first().locator('time')).toBeVisible();
  await expect(rows.first()).not.toContainText(/\d\.\d/);

  await page.goto(`/groups/${groupId}/members/${userIdOf(stranger)}/assessments`);
  await expect(page.getByText('We could not find this member in your groups.')).toBeVisible();
  await page.context().close();
});

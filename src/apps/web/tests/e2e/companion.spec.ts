import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { newEmail, section } from './support/flows';
import { LEVEL2, LEVEL3, ensureRules, openCompanion, replies, say } from './support/companion';
import { mailText, mailedLink } from './support/mail';

const skipSmall = (name: string) =>
  test.skip(name !== 'desktop', 'the layout spec covers the small screens');

test('C1-C12 companion: persona, chat, face, voice, notebook, delete everything', async ({
  page,
  context,
}, info) => {
  skipSmall(info.project.name);
  await context.grantPermissions(['microphone']);
  // the fake speech provider reads binary frames as text, so the first mic chunk is swapped
  await page.routeWebSocket(/\/v1\/assistant\/live/, (ws) => {
    const server = ws.connectToServer();
    let swapped = false;
    ws.onMessage((message) => {
      if (typeof message === 'string') return server.send(message);
      if (swapped) return;
      swapped = true;
      server.send(Buffer.from('e2e voice hello'));
      server.send(Buffer.from('<end>'));
    });
  });
  await openCompanion(page, 'cmp');

  const face = page.getByRole('img', { name: "Serenite's face" });
  await expect(face).toHaveAttribute('data-expression', 'neutral');
  await say(page, 'Hello Serenite', 1);
  await expect(face).toHaveAttribute('data-expression', 'listening');

  await page.getByRole('button', { name: 'Talk by voice' }).click();
  await expect(page.getByText('I am listening. Just talk.')).toBeVisible();
  await expect(page.getByLabel('Your message')).toHaveCount(0);
  await expect(page.getByRole('log').getByText('e2e voice hello')).toBeVisible();
  await expect(replies(page)).toHaveCount(2);
  await page.getByRole('button', { name: 'Back to typing' }).click();
  await expect(page.getByLabel('Your message')).toBeVisible();

  await page.getByRole('button', { name: 'End this conversation' }).click();
  await expect(page.getByText('This conversation has ended.')).toBeVisible();
  await expect(page.getByText('Your notebook is updated.')).toBeVisible({ timeout: 30_000 });

  await page.goto('/companion/notebook');
  await expect(page.getByRole('heading', { name: 'What helps' })).toBeVisible();
  await expect(page.getByRole('paragraph').filter({ hasText: 'Walking helps.' })).toBeVisible();
  await page.getByLabel('Kind of note').selectOption({ label: 'Goals' });
  await page.getByLabel('Add a note').fill('Sleep before midnight');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('button', { name: /Remove.*Walking helps/ }).click();
  await page.getByRole('button', { name: 'Save notebook' }).click();
  await expect(page.getByRole('button', { name: 'Save notebook' })).toBeDisabled();
  await page.reload();
  await expect(
    page.getByRole('paragraph').filter({ hasText: 'Sleep before midnight' }),
  ).toBeVisible();
  await expect(page.getByText('Walking helps.')).toHaveCount(0);

  await page.goto('/companion/settings');
  await expect(page.getByText(/^Conversation on /).first()).toBeVisible();
  const wipe = section(page, 'Delete everything in the companion');
  await wipe.getByRole('button', { name: 'Delete everything' }).click();
  const dialog = page.getByRole('dialog');
  const confirm = dialog.getByRole('button', { name: 'Delete everything' });
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel('Type delete to confirm').fill('delete');
  await confirm.click();
  await expect(page.getByText('The companion is cleared.')).toBeVisible();
  await page.reload();
  await expect(page.getByText('No saved conversations in the last 30 days.')).toBeVisible();
  await page.goto('/companion');
  await expect(page.getByRole('heading', { name: 'Set up your companion' })).toBeVisible();
  await page.goto('/companion/notebook');
  await expect(page.getByText('Sleep before midnight')).toHaveCount(0);
});

test('C5-C11 safety: level 2 countdown, Not now, contact invite, level 3 alert', async ({
  page,
  browser,
  baseURL,
}, info) => {
  skipSmall(info.project.name);
  await ensureRules(browser, baseURL);
  await openCompanion(page, 'cms', 'Male');

  await page.goto('/companion/contacts');
  const contact = newEmail(`friend-${randomUUID().slice(0, 4)}`);
  await page.getByLabel('Their name', { exact: true }).fill('Rafi');
  await page.getByLabel('How they know you', { exact: true }).fill('E2E Rina');
  await page.getByLabel('Email (optional)', { exact: true }).fill(contact);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Send the invitation' }).click();
  await expect(page.getByText('Waiting for their answer')).toBeVisible();

  const link = await mailedLink(
    contact,
    /trusted contact/i,
    /https?:\/\/[^\s"<>]*contact-invite\/[^\s"<>]+/,
  );
  const guest = await browser.newContext({ ...(baseURL && { baseURL }) });
  const invite = await guest.newPage();
  await invite.goto(link);
  await expect(invite.getByText(/E2E Rina would like to add you/)).toBeVisible();
  await invite.getByRole('button', { name: 'Yes, you can tell me' }).click();
  await expect(invite.getByText('Thank you. You are now on their list.')).toBeVisible();
  await invite.reload();
  await expect(invite.getByText(/not available any more/)).toBeVisible();
  await guest.close();
  await page.reload();
  await expect(page.getByText('Agreed to be told')).toBeVisible();

  await page.goto('/companion');
  await say(page, `I feel low, ${LEVEL2}`, 1);
  const safety = page.getByRole('alert').filter({ hasText: 'You are not alone' });
  await expect(safety).toBeVisible();
  await expect(
    safety.getByText('A trained person on Serenite can talk with you too.'),
  ).toBeVisible();
  await expect(safety.getByText(/If you do not tell us you are okay/)).toBeVisible();
  await safety.getByRole('button', { name: 'Not now, I am okay' }).click();
  await expect(safety.getByText('Understood. We will not contact anyone now.')).toBeVisible();
  await expect(safety.getByRole('button', { name: 'Not now, I am okay' })).toHaveCount(0);

  await say(page, `It is worse, ${LEVEL3}`, 2);
  await expect(
    safety.getByText('We have let your trusted contacts know that you may need support.'),
  ).toBeVisible({ timeout: 30_000 });
  const alert = await mailText(contact, /may need support now/i);
  expect(alert).toContain('E2E Rina named you as someone they trust');
});

import type { Browser, Page } from '@playwright/test';
import { query, sql } from './db';
import { createUser, signIn } from './flows';

const userId = (email: string) => query('auth', `select id from "user" where email = '${email}'`);

export const clearThreads = () => sql('groups', 'delete from support_thread');

// Same effect as the escalation event, without a whole sitting.
export const openThread = (email: string): string =>
  query(
    'groups',
    `insert into support_thread (id, member_id, status, assessment_id, opened_at, last_escalated_at)
     values (gen_random_uuid(), '${userId(email)}', 'open', gen_random_uuid()::text, now(), now())
     returning id`,
  ).split('\n')[0]!;

export const threadStatus = (id: string) =>
  query('groups', `select status from support_thread where id = '${id}'`);

export function rename(email: string, name: string) {
  sql('auth', `update "user" set name = '${name}' where email = '${email}'`);
  sql('groups', `update user_directory set name = '${name}' where user_id = '${userId(email)}'`);
}

// Role and name are set before the first sign-in so the token carries the role.
export async function responder(browser: Browser, baseURL: string | undefined, name: string) {
  const email = await createUser(browser, baseURL, name.toLowerCase());
  sql('auth', `update "user" set role = 'responder' where email = '${email}'`);
  rename(email, name);
  const context = await browser.newContext({ ...(baseURL && { baseURL }) });
  const page = await context.newPage();
  await signIn(page, email);
  await page.waitForURL((url) => !url.pathname.includes('sign-in'));
  return { email, page, context };
}

export const send = async (page: Page, text: string) => {
  await page.getByLabel('Your message').fill(text);
  await page.getByRole('button', { name: 'Send' }).click();
};

import type { Browser, Page } from '@playwright/test';
import { query, sql } from './db';
import { createUser, signIn } from './flows';
import { newAdmin } from './group-admin';
import { grantRole } from './groups';

const userId = (email: string) => query('auth', `select id from "user" where email = '${email}'`);

export const clearThreads = () => sql('groups', 'delete from support_thread');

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

// The role goes through auth so notify learns it from the event; sign in after the grant.
export async function responder(browser: Browser, baseURL: string | undefined, name: string) {
  const email = await createUser(browser, baseURL, name.toLowerCase());
  const admin = await newAdmin(browser, baseURL, '/');
  await grantRole(admin.page, email, 'responder');
  await admin.page.context().close();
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

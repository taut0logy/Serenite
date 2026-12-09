import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';
import { query, sql } from './db';

export const groupsDb = (statement: string) => query('groups', statement);
export const matcherDb = (statement: string) => query('matcher', statement);

const userId = (email: string) => query('auth', `select id from "user" where email = '${email}'`);

// Bootstrap only: the first admin has no one to grant the role. The admin console also needs a
// 2FA session, which newAdmin sets up.
export const makeAdmin = (email: string) =>
  sql('auth', `update "user" set role = 'admin' where email = '${email}'`);

export const bearer = async (page: Page): Promise<string> => {
  const res = await page.request.get('/v1/auth/token');
  return ((await res.json()) as { token: string }).token;
};

const authed = async (page: Page) => ({ authorization: `Bearer ${await bearer(page)}` });

export const grantRole = async (
  adminPage: Page,
  email: string,
  role: 'facilitator' | 'responder',
) => {
  const res = await adminPage.request.put(`/v1/auth/admin/users/${userId(email)}/roles`, {
    headers: { ...(await authed(adminPage)), 'idempotency-key': randomUUID() },
    data: { roles: ['user', role], reason: 'e2e setup' },
  });
  if (!res.ok()) throw new Error(`grant role ${res.status()} ${await res.text()}`);
};

export const createGroup = async (adminPage: Page, body: object) => {
  const res = await adminPage.request.post('/v1/groups', {
    headers: await authed(adminPage),
    data: body,
  });
  if (!res.ok()) throw new Error(`create group ${res.status()} ${await res.text()}`);
  return (await res.json()) as { id: string };
};

export const archiveGroup = async (adminPage: Page, groupId: string) => {
  const res = await adminPage.request.delete(`/v1/groups/${groupId}`, {
    headers: await authed(adminPage),
  });
  if (!res.ok()) throw new Error(`archive group ${res.status()}`);
};

export const setSchedule = async (
  adminPage: Page,
  groupId: string,
  schedule: object | null,
  from = 'now',
) => {
  const res = await adminPage.request.put(`/v1/groups/${groupId}/schedule`, {
    headers: await authed(adminPage),
    data: { schedule, from },
  });
  if (!res.ok()) throw new Error(`set schedule ${res.status()}`);
};

export const setLatestEligibility = (
  email: string,
  {
    band,
    escalated = false,
  }: { band: 'MINIMAL' | 'MILD' | 'MODERATE' | 'SEVERE'; escalated?: boolean },
) =>
  sql(
    'profile',
    `update assessment set overall_severity = '${band}', risk_escalated = ${escalated}
     where user_id = '${userId(email)}'
       and seq = (select max(seq) from assessment where user_id = '${userId(email)}')`,
  );

// The matcher learns of escalation from an event; mirror it for the SQL-edited assessment.
export const escalateInMatcher = (email: string) =>
  sql(
    'matcher',
    `update user_profile set risk_escalated = true where user_id = '${userId(email)}'`,
  );

export const insertSuggestion = (
  email: string,
  currentGroupId: string,
  alternatives: object[] = [],
  trigger = 'assessment',
  domains: string[] = [],
) =>
  sql(
    'groups',
    `insert into rematch_suggestion (id, user_id, current_group_id, trigger, alternatives, domains, status, created_at)
     values (gen_random_uuid(), '${userId(email)}', '${currentGroupId}', '${trigger}',
       '${JSON.stringify(alternatives)}', '${JSON.stringify(domains)}', 'pending', now())`,
  );

export const escalateMember = (email: string) => {
  setLatestEligibility(email, { band: 'MILD', escalated: true });
  escalateInMatcher(email);
};

export const claimAsResponder = async (responderPage: Page, threadId: string) => {
  const res = await responderPage.request.post(`/v1/groups/support/threads/${threadId}/claim`, {
    headers: await authed(responderPage),
  });
  if (!res.ok()) throw new Error(`claim failed: ${res.status()}`);
};

export const notifyItems = async (page: Page) => {
  const res = await page.request.get('/v1/notifications?limit=50', {
    headers: await authed(page),
  });
  return ((await res.json()) as { items: { kind: string; readAt: string | null }[] }).items;
};

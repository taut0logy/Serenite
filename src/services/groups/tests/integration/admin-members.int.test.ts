import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { groupBody, startGroups, type Harness } from './harness.js';
import { addUser, code, joinGroup } from './schedule-fixtures.js';

let h: Harness;
beforeAll(async () => {
  h = await startGroups('groups_int_admin_members', { consumers: false });
});
afterAll(async () => {
  await h.stop();
});

const snapshot = (userId: string) => ({
  userId,
  assessmentId: randomUUID(),
  overallSeverity: 'MILD' as const,
  riskEscalated: false,
  completedAt: '2026-12-01T10:00:00.000Z',
});
const group = async (over: Record<string, unknown> = {}) => {
  const res = await h.admin$(
    'POST',
    '/v1/groups',
    groupBody({ name: `g-${randomUUID()}`, minBand: 'MILD', maxBand: 'MILD', ...over }),
  );
  return (await res.json()) as { id: string; version: number };
};
const member = async (groupId: string, name = 'Rina Akter') => {
  const u = `user-${randomUUID()}`;
  await addUser(h, u, name);
  await joinGroup(h, u, groupId);
  h.profile.set(u, snapshot(u));
  return u;
};
const audits = (subject: string) => h.audits(subject);
const base = (id: string) => `/v1/groups/admin/groups/${id}`;

test('lists members with display name and join time; non-admins and admins without 2FA are refused', async () => {
  const g = await group();
  const u = await member(g.id);
  const res = await h.admin$('GET', `${base(g.id)}/members`);
  const [row] = (await res.json()) as Array<{ userId: string; name: string }>;
  expect(row).toMatchObject({ userId: u, name: 'Rina' });
  for (const roles of [['user'], ['responder'], ['facilitator']]) {
    expect((await h.call(roles, 'GET', `${base(g.id)}/members`)).status).toBe(403);
  }
  const noOtp = await h.call(
    ['admin'],
    'GET',
    `${base(g.id)}/members`,
    undefined,
    'a',
    {},
    {
      amr: ['pwd'],
    },
  );
  expect([noOtp.status, await code(noOtp)]).toEqual([403, 'auth.two_factor_required']);
});

test('remove ends the membership, flags the event, audits once and needs a reason', async () => {
  const g = await group();
  const u = await member(g.id);
  const path = `${base(g.id)}/members/${u}`;
  expect((await h.admin$('DELETE', path, {})).status).toBe(400);
  const res = await h.admin$('DELETE', path, { reason: 'Asked to leave by facilitator' });
  expect(res.status).toBe(204);
  const events = await h.events(u);
  expect(events.filter((e) => e.type === 'groups.membership.left.v1')).toMatchObject([
    { data: { groupId: g.id, userId: u, reason: 'left', byAdmin: true } },
  ]);
  const found = await audits(u);
  expect(found).toHaveLength(1);
  expect(found[0]!.data).toMatchObject({
    actorRole: 'admin',
    action: 'group.member.removed',
    targetType: 'user',
    targetId: u,
    reason: 'Asked to leave by facilitator',
  });
  expect((await h.admin$('DELETE', path, { reason: 'again' })).status).toBe(404);
  expect(await audits(u)).toHaveLength(1);
  for (const roles of [['responder'], ['facilitator'], ['user']]) {
    expect((await h.call(roles, 'DELETE', path, { reason: 'r' })).status).toBe(403);
  }
});

test('move replaces the membership with flagged events; a full target is group.full unless it has a waitlist', async () => {
  const from = await group();
  const full = await group({ capacity: 3 });
  for (let i = 0; i < 3; i++) await member(full.id);
  const u = await member(from.id);
  const move = (to: string, reason = 'Better fit') =>
    h.admin$('POST', `${base(from.id)}/members/${u}/move`, { toGroupId: to, reason });

  const refused = await move(full.id);
  expect([refused.status, await code(refused)]).toEqual([409, 'group.full']);
  expect(await audits(u)).toHaveLength(0);

  expect(
    (await h.admin$('PUT', `${base(full.id)}/capacity`, { capacity: 3, waitlist: true })).status,
  ).toBe(200);
  expect((await move(full.id)).status).toBe(204);
  const events = await h.events(u);
  expect(events.filter((e) => e.type === 'groups.membership.left.v1')).toMatchObject([
    { data: { groupId: from.id, reason: 'rematched', byAdmin: true } },
  ]);
  expect(events.filter((e) => e.type === 'groups.membership.joined.v1')).toMatchObject([
    { data: { groupId: full.id, byAdmin: true } },
  ]);
  const found = await audits(u);
  expect(found).toHaveLength(1);
  expect(found[0]!.data).toMatchObject({ action: 'group.member.moved', reason: 'Better fit' });
  const gone = await move(full.id);
  expect([gone.status, await code(gone)]).toEqual([409, 'group.not_member']);
});

test('capacity change enforces the member floor, keeps the version in step and audits once', async () => {
  const g = await group({ capacity: 6 });
  for (let i = 0; i < 4; i++) await member(g.id);
  const low = await h.admin$('PUT', `${base(g.id)}/capacity`, { capacity: 3, waitlist: false });
  expect([low.status, await code(low)]).toEqual([409, 'group.capacity_below_members']);
  const ok = await h.admin$('PUT', `${base(g.id)}/capacity`, { capacity: 10, waitlist: true });
  expect(await ok.json()).toMatchObject({ capacity: 10, waitlist: true, version: 2 });
  const found = (await audits(g.id)).filter((e) => e.data['action'] !== 'group.created');
  expect(found).toHaveLength(1);
  expect(found[0]!.data).toMatchObject({ action: 'group.capacity.changed', targetId: g.id });
  expect(
    (
      await h.call(['facilitator'], 'PUT', `${base(g.id)}/capacity`, {
        capacity: 5,
        waitlist: false,
      })
    ).status,
  ).toBe(403);
});

test('facilitator assignment is audited once', async () => {
  const g = await group();
  const f = `user-${randomUUID()}`;
  await addUser(h, f, 'Fatema Khan', ['user', 'facilitator']);
  expect((await h.admin$('PUT', `/v1/groups/${g.id}/facilitator`, { userId: f })).status).toBe(200);
  const found = (await audits(g.id)).filter((e) => e.data['action'] !== 'group.created');
  expect(found.map((e) => e.data['action'])).toEqual(['group.facilitator.changed']);
});

test('facilitates answers 204 for an active group the member belongs to, 404 for archived or former', async () => {
  const g = await group();
  const f = `user-${randomUUID()}`;
  await addUser(h, f, 'Fatema Khan', ['user', 'facilitator']);
  await h.admin$('PUT', `/v1/groups/${g.id}/facilitator`, { userId: f });
  const u = await member(g.id);
  const ask = async (issuer = 'profile', facilitator = f, who = u) =>
    fetch(`${h.internalBase}/internal/facilitates/${facilitator}/${who}`, {
      headers: { authorization: `Bearer ${await h.serviceToken(issuer)}` },
    });
  expect((await ask()).status).toBe(204);
  expect((await ask('profile', `user-${randomUUID()}`)).status).toBe(404);
  expect((await ask('meet')).status).toBe(401);
  expect((await fetch(`${h.internalBase}/internal/facilitates/${f}/${u}`)).status).toBe(401);
  await h.admin$('DELETE', `${base(g.id)}/members/${u}`, { reason: 'left' });
  expect((await ask()).status).toBe(404);
  const u2 = await member(g.id);
  await h.admin$('DELETE', `/v1/groups/${g.id}`);
  expect((await ask('profile', f, u2)).status).toBe(404);
});

test('a move withdraws the pending rematch suggestion for the old seat', async () => {
  const [from, to] = [await group(), await group()];
  const u = await member(from.id);
  const suggestion = randomUUID();
  await h.db.$executeRawUnsafe(
    `insert into rematch_suggestion (id, user_id, current_group_id, trigger, alternatives, domains, created_at)
     values ($1::uuid, $2, $3::uuid, 'drift', '[]'::jsonb, '[]'::jsonb, now())`,
    suggestion,
    u,
    from.id,
  );
  const res = await h.admin$('POST', `${base(from.id)}/members/${u}/move`, {
    toGroupId: to.id,
    reason: 'Better fit',
  });
  expect(res.status).toBe(204);
  const [row] = await h.db.$queryRawUnsafe<Array<{ status: string }>>(
    'select status from rematch_suggestion where id = $1::uuid',
    suggestion,
  );
  expect(row!.status).toBe('withdrawn');
  expect((await h.events(u)).filter((e) => e.type === 'groups.rematch.resolved.v1')).toHaveLength(
    1,
  );
});

test('the actor limit answers 429 after 30 mutations a minute', async () => {
  const g = await group();
  const put = () =>
    h.call(
      ['admin'],
      'PUT',
      `${base(g.id)}/capacity`,
      { capacity: 8, waitlist: false },
      'busy-admin',
    );
  for (let i = 0; i < 30; i++) expect((await put()).status).toBe(200);
  const res = await put();
  expect([res.status, await code(res)]).toEqual([429, 'request.rate_limited']);
});

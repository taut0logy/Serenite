import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { purgeUser } from '../../src/application/purge-user.js';
import { createGroupStore } from '../../src/infrastructure/prisma-group-store.js';
import { createSupportStore } from '../../src/infrastructure/prisma-support-store.js';
import { createUserDirectory } from '../../src/infrastructure/prisma-user-directory.js';
import { createUserPurge } from '../../src/infrastructure/prisma-user-purge.js';
import { groupBody, startGroups, type Harness } from './harness.js';
import { addUser } from './schedule-fixtures.js';

let h: Harness;
beforeAll(async () => {
  h = await startGroups('groups_int_join', { consumers: false });
});
afterAll(async () => {
  await h.stop();
});

type Band = 'MINIMAL' | 'MILD' | 'MODERATE' | 'SEVERE';
const user = () => `user-${randomUUID()}`;
const code = async (res: Response) => ((await res.json()) as { code: string }).code;
const snapshot = (userId: string, level: Band = 'MILD', riskEscalated = false) => ({
  userId,
  assessmentId: randomUUID(),
  overallSeverity: level,
  riskEscalated,
  completedAt: '2026-12-01T10:00:00.000Z',
});
const eligible = (level: Band = 'MILD') => {
  const u = user();
  h.profile.set(u, snapshot(u, level));
  return u;
};
const create = async (over: Record<string, unknown> = {}) => {
  const res = await h.admin$(
    'POST',
    '/v1/groups',
    groupBody({ name: `g-${randomUUID()}`, minBand: 'MILD', maxBand: 'MILD', ...over }),
  );
  expect(res.status).toBe(201);
  return (await res.json()) as { id: string; version: number };
};
const join = (u: string, groupId: string, headers?: Record<string, string>) =>
  h.call(['user'], 'POST', `/v1/groups/${groupId}/members`, undefined, u, headers);
const leave = (u: string, groupId: string) =>
  h.call(['user'], 'DELETE', `/v1/groups/${groupId}/members/me`, undefined, u);
const purge = (u: string) =>
  h.db.$transaction((tx) =>
    purgeUser(
      {
        directory: createUserDirectory(tx),
        groups: createGroupStore(tx),
        support: createSupportStore(tx),
        clock: () => new Date(),
        purge: createUserPurge(tx),
      },
      u,
    ),
  );
const active = (groupId: string) =>
  h.count(
    'select count(*) as n from membership where group_id = $1::uuid and left_at is null',
    groupId,
  );

test('exit: escalated snapshot is 403 eligibility.risk_escalated though the group fits, nothing stored, no event', async () => {
  const g = await create();
  const u = user();
  h.profile.set(u, snapshot(u, 'MILD', true));
  const res = await join(u, g.id);
  expect([res.status, await code(res)]).toEqual([403, 'eligibility.risk_escalated']);
  expect(await active(g.id)).toBe(0);
  expect(await h.events(u)).toEqual([]);
});

test('no assessment 403 eligibility.assessment_required; stub down, slow (4 s) or 500 is 503 eligibility.unavailable', async () => {
  const g = await create();
  for (const [answer, status, problem] of [
    ['none', 403, 'eligibility.assessment_required'],
    ['error', 503, 'eligibility.unavailable'],
    ['slow', 503, 'eligibility.unavailable'],
  ] as const) {
    const u = user();
    h.profile.set(u, answer);
    const res = await join(u, g.id);
    expect([res.status, await code(res)]).toEqual([status, problem]);
  }
  expect(await active(g.id)).toBe(0);
}, 15_000);

test('band below min or above max is 403 eligibility.band_out_of_range; facilitator-required group without one is 409', async () => {
  const mild = await create();
  for (const level of ['MINIMAL', 'MODERATE'] as const) {
    const res = await join(eligible(level), mild.id);
    expect([res.status, await code(res)]).toEqual([403, 'eligibility.band_out_of_range']);
  }
  const needsLead = await create({ minBand: 'MODERATE', maxBand: 'MODERATE' });
  const res = await join(eligible('MODERATE'), needsLead.id);
  expect([res.status, await code(res)]).toEqual([409, 'group.facilitator_required']);
});

test('a facilitator cannot join the group they lead, nor lead a group they belong to', async () => {
  const g = await create();
  const lead = eligible();
  await addUser(h, lead, 'Lena Lead', ['user', 'facilitator']);
  await h.admin$('PUT', `/v1/groups/${g.id}/facilitator`, { userId: lead });
  const res = await join(lead, g.id);
  expect([res.status, await code(res)]).toEqual([409, 'group.leads_group']);

  const other = await create();
  expect((await join(lead, other.id)).status).toBe(201);
  const assign = await h.admin$('PUT', `/v1/groups/${other.id}/facilitator`, { userId: lead });
  expect([assign.status, await code(assign)]).toEqual([409, 'group.facilitator_is_member']);
});

test('exit: two concurrent joins for the last seat, exactly one 201 and one 409 group.full; memberCount equals capacity', async () => {
  const g = await create({ capacity: 3 });
  for (let i = 0; i < 2; i++) expect((await join(eligible(), g.id)).status).toBe(201);
  const results = await Promise.all([join(eligible(), g.id), join(eligible(), g.id)]);
  expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
  const refused = results.find((r) => r.status === 409)!;
  expect(await code(refused)).toBe('group.full');
  expect(await active(g.id)).toBe(3);
  const view = (await (await h.call(['user'], 'GET', `/v1/groups/${g.id}`)).json()) as {
    memberCount: number;
  };
  expect(view.memberCount).toBe(3);
});

test('one user joining four groups at once: three memberships, one 409 group.limit_reached', async () => {
  const groups = await Promise.all([create(), create(), create(), create()]);
  const u = eligible();
  const results = await Promise.all(groups.map((g) => join(u, g.id)));
  expect(results.map((r) => r.status).sort()).toEqual([201, 201, 201, 409]);
  expect(await code(results.find((r) => r.status === 409)!)).toBe('group.limit_reached');
  const me = (await (await h.call(['user'], 'GET', '/v1/groups/me', undefined, u)).json()) as {
    memberships: Array<{ group: { isMember: boolean }; conflictsWith: string[] }>;
    facilitating: unknown[];
  };
  expect(me.memberships).toHaveLength(3);
  expect(me.memberships.every((m) => m.group.isMember && m.conflictsWith.length === 0)).toBe(true);
  expect(me.facilitating).toEqual([]);
});

test('same Idempotency-Key replays; second key for an active membership is 409 group.already_member', async () => {
  const g = await create();
  const u = eligible();
  const key = { 'idempotency-key': randomUUID() };
  const first = await join(u, g.id, key);
  const replay = await join(u, g.id, key);
  expect([first.status, replay.status]).toEqual([201, 201]);
  expect(await replay.json()).toEqual(await first.json());
  expect(await active(g.id)).toBe(1);
  const again = await join(u, g.id);
  expect([again.status, await code(again)]).toEqual([409, 'group.already_member']);
});

test('join racing archive never leaves an active membership in an archived group', async () => {
  for (let i = 0; i < 5; i++) {
    const g = await create();
    const users = Array.from({ length: 3 }, () => eligible());
    await Promise.all([
      ...users.map((u) => join(u, g.id)),
      h.admin$('DELETE', `/v1/groups/${g.id}`),
    ]);
    expect(await active(g.id)).toBe(0);
    const ended = await h.count(
      "select count(*) as n from kit.outbox_event where type = 'groups.membership.left.v1' and envelope->'data'->>'groupId' = $1 and envelope->'data'->>'reason' = 'group_archived'",
      g.id,
    );
    expect(ended).toBe(
      await h.count('select count(*) as n from membership where group_id = $1::uuid', g.id),
    );
  }
});

test('capacity edit below member count is 409 group.capacity_below_members', async () => {
  const g = await create({ capacity: 4 });
  for (let i = 0; i < 4; i++) await join(eligible(), g.id);
  const res = await h.admin$('PATCH', `/v1/groups/${g.id}`, { expectedVersion: 1, capacity: 3 });
  expect([res.status, await code(res)]).toEqual([409, 'group.capacity_below_members']);
});

test('leave ends the membership, enqueues left, frees the seat; leave twice is 404 group.not_member', async () => {
  const g = await create({ capacity: 3 });
  const [a, ...rest] = [eligible(), eligible(), eligible()];
  for (const u of [a, ...rest]) expect((await join(u, g.id)).status).toBe(201);
  expect((await join(eligible(), g.id)).status).toBe(409);
  expect((await leave(a, g.id)).status).toBe(204);
  const [joined, left] = await h.events(a);
  expect([joined!.type, joined!.version, left!.type, left!.version]).toEqual([
    'groups.membership.joined.v1',
    1,
    'groups.membership.left.v1',
    2,
  ]);
  expect(left!.data).toMatchObject({ groupId: g.id, userId: a, reason: 'left' });
  expect((await join(eligible(), g.id)).status).toBe(201);
  const twice = await leave(a, g.id);
  expect([twice.status, await code(twice)]).toEqual([404, 'group.not_member']);
  expect((await join(a, g.id)).status).toBe(409);
  expect((await h.events(a)).length).toBe(2);
});

test('joined event carries assessmentId and assessmentCompletedAt with subject = userId', async () => {
  const g = await create();
  const u = user();
  const snap = snapshot(u);
  h.profile.set(u, snap);
  const res = await join(u, g.id);
  const body = (await res.json()) as { membershipId: string; joinedAt: string };
  const [event] = await h.events(u);
  expect(event).toMatchObject({ type: 'groups.membership.joined.v1', subject: u, version: 1 });
  expect(event!.data).toEqual({
    groupId: g.id,
    userId: u,
    joinedAt: body.joinedAt,
    assessmentId: snap.assessmentId,
    assessmentCompletedAt: snap.completedAt,
    placement: 'direct',
    policyVersion: 'v1',
  });
});

test('archive ends memberships with reason group_archived; purge ends the user memberships with reason deleted', async () => {
  const g = await create();
  const [a, b] = [eligible(), eligible()];
  await join(a, g.id);
  await join(b, g.id);
  expect((await h.admin$('DELETE', `/v1/groups/${g.id}`)).status).toBe(204);
  expect(await active(g.id)).toBe(0);
  expect((await h.events(a)).at(-1)!.data).toMatchObject({ reason: 'group_archived' });

  const kept = await create();
  const u = eligible();
  await join(u, kept.id);
  await purge(u);
  expect(await active(kept.id)).toBe(0);
  const events = await h.events(u);
  expect(events.map((e) => e.type)).toContain('groups.membership.left.v1');
  expect(events.find((e) => e.type.includes('left'))!.data).toMatchObject({ reason: 'deleted' });
});

test('join after purge is refused and stores nothing', async () => {
  const g = await create();
  const u = eligible();
  await purge(u);
  const res = await join(u, g.id);
  expect([res.status, await code(res)]).toEqual([403, 'eligibility.assessment_required']);
  expect(await active(g.id)).toBe(0);
});

test('purge replay: no new events, nothing recreated, first purge left event kept', async () => {
  const g = await create();
  const u = eligible();
  await join(u, g.id);
  await purge(u);
  const before = (await h.events(u)).map((e) => e.type).sort();
  expect(before).toEqual(['groups.membership.left.v1', 'groups.user.purged.v1']);
  await purge(u);
  expect((await h.events(u)).map((e) => e.type).sort()).toEqual(before);
  expect(await h.count('select count(*) as n from membership where user_id = $1', u)).toBe(1);
  expect(await h.count('select count(*) as n from user_directory where user_id = $1', u)).toBe(0);
});

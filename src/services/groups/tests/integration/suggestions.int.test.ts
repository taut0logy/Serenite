import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { purgeUser } from '../../src/application/purge-user.js';
import { withdrawSuggestions } from '../../src/application/withdraw-suggestions.js';
import { createGroupStore } from '../../src/infrastructure/prisma-group-store.js';
import { createSuggestionStore } from '../../src/infrastructure/prisma-suggestion-store.js';
import { createSupportStore } from '../../src/infrastructure/prisma-support-store.js';
import { createUserDirectory } from '../../src/infrastructure/prisma-user-directory.js';
import { createUserPurge } from '../../src/infrastructure/prisma-user-purge.js';
import { groupBody, startGroups, waitFor, type Harness } from './harness.js';

let h: Harness;
beforeAll(async () => {
  h = await startGroups('groups_int_suggest');
});
afterAll(async () => {
  await h.stop();
});

type Band = 'MINIMAL' | 'MILD' | 'MODERATE' | 'SEVERE';
const user = () => `user-${randomUUID()}`;
const snapshot = (userId: string, riskEscalated = false) => ({
  userId,
  assessmentId: randomUUID(),
  overallSeverity: 'MILD' as Band,
  riskEscalated,
  completedAt: '2026-12-01T10:00:00.000Z',
});
const eligible = () => {
  const u = user();
  h.profile.set(u, snapshot(u));
  return u;
};
const create = async (over: Record<string, unknown> = {}) => {
  const res = await h.admin$(
    'POST',
    '/v1/groups',
    groupBody({ name: `g-${randomUUID()}`, minBand: 'MILD', maxBand: 'MILD', ...over }),
  );
  return ((await res.json()) as { id: string }).id;
};
const join = (u: string, groupId: string) =>
  h.call(['user'], 'POST', `/v1/groups/${groupId}/members`, undefined, u);
const code = async (res: Response) => ((await res.json()) as { code: string }).code;
const active = (u: string, groupId: string) =>
  h.count(
    'select count(*) as n from membership where user_id = $1 and group_id = $2::uuid and left_at is null',
    u,
    groupId,
  );
const statusOf = async (id: string) =>
  (
    await h.db.$queryRawUnsafe<Array<{ status: string }>>(
      'select status from rematch_suggestion where id = $1::uuid',
      id,
    )
  )[0]?.status;
const resolved = async (u: string) =>
  (await h.events(u))
    .filter((e) => e.type === 'groups.rematch.resolved.v1')
    .map((e) => e.data as { proposalId: string; outcome: string; groupId: string | null });

async function proposed(
  u: string,
  current: string,
  alternatives: string[],
  proposedAt = new Date(),
) {
  const proposalId = randomUUID();
  await h.propose({
    proposalId,
    userId: u,
    currentGroupId: current,
    trigger: 'assessment',
    alternatives: alternatives.map((groupId) => ({ groupId, score: 90 })),
    domains: ['depression'],
    proposedAt: proposedAt.toISOString(),
  });
  await waitFor(async () => (await statusOf(proposalId)) !== undefined);
  return proposalId;
}
async function placed(alternativeCount = 1) {
  const u = eligible();
  const current = await create();
  const alternatives = await Promise.all(Array.from({ length: alternativeCount }, () => create()));
  expect((await join(u, current)).status).toBe(201);
  return { u, current, alternatives, id: await proposed(u, current, alternatives) };
}
const accept = (u: string, id: string, body: Record<string, unknown>) =>
  h.call(['user'], 'POST', `/v1/groups/suggestions/${id}/accept`, body, u);
const dismiss = (u: string, id: string) =>
  h.call(['user'], 'POST', `/v1/groups/suggestions/${id}/dismiss`, undefined, u);
const mine = async (u: string) =>
  (
    (await (await h.call(['user'], 'GET', '/v1/groups/suggestions/me', undefined, u)).json()) as {
      suggestion: {
        id: string;
        currentGroup: { id: string };
        alternatives: Array<{ group: { id: string }; reasons: string[] }>;
      } | null;
    }
  ).suggestion;

test('proposal stored as pending; a second pending for the user is withdrawn', async () => {
  const { u, current, alternatives, id } = await placed();
  const view = await mine(u);
  expect(view?.id).toBe(id);
  expect(view?.currentGroup.id).toBe(current);
  expect(view?.alternatives.map((a) => [a.group.id, a.reasons])).toEqual([
    [alternatives[0], ['depression']],
  ]);

  const second = await proposed(u, current, alternatives);
  expect(await statusOf(second)).toBe('withdrawn');
  expect(await resolved(u)).toMatchObject([
    { proposalId: second, outcome: 'withdrawn', groupId: null },
  ]);
  expect(await statusOf(id)).toBe('pending');

  const stranger = eligible();
  const orphan = await proposed(stranger, current, alternatives);
  expect(await statusOf(orphan)).toBe('withdrawn');
  expect(await mine(stranger)).toBeNull();
});

test('accept joins through every eligibility check and optionally leaves the current group (reason rematched); emits resolved accepted', async () => {
  const { u, current, alternatives, id } = await placed(2);
  const outside = await create();
  const bad = await accept(u, id, { groupId: outside, leaveCurrent: true });
  expect([bad.status, await code(bad)]).toEqual([400, 'request.invalid']);

  const res = await accept(u, id, { groupId: alternatives[0], leaveCurrent: true });
  expect(res.status).toBe(200);
  expect(await active(u, alternatives[0]!)).toBe(1);
  expect(await active(u, current)).toBe(0);
  const left = (await h.events(u)).filter((e) => e.type === 'groups.membership.left.v1');
  expect(left.map((e) => e.data['reason'])).toEqual(['rematched']);
  const joined = (await h.events(u)).filter((e) => e.type === 'groups.membership.joined.v1');
  expect(joined.map((e) => e.data['placement'])).toEqual(['direct', 'rematch']);
  expect(await statusOf(id)).toBe('accepted');
  expect(await resolved(u)).toMatchObject([
    { proposalId: id, outcome: 'accepted', groupId: alternatives[0] },
  ]);

  const keep = await placed();
  expect(
    (await accept(keep.u, keep.id, { groupId: keep.alternatives[0], leaveCurrent: false })).status,
  ).toBe(200);
  expect(await active(keep.u, keep.current)).toBe(1);
  expect(await active(keep.u, keep.alternatives[0]!)).toBe(1);
});

test('accept refused (full, escalated) returns the join problem and keeps the suggestion pending', async () => {
  const full = await placed();
  const target = full.alternatives[0]!;
  const group = await h.admin$('PATCH', `/v1/groups/${target}`, {
    expectedVersion: 1,
    capacity: 3,
  });
  expect(group.status).toBe(200);
  for (let i = 0; i < 3; i++) expect((await join(eligible(), target)).status).toBe(201);
  const refused = await accept(full.u, full.id, { groupId: target, leaveCurrent: true });
  expect([refused.status, await code(refused)]).toEqual([409, 'group.full']);

  const risky = await placed();
  h.profile.set(risky.u, snapshot(risky.u, true));
  const blocked = await accept(risky.u, risky.id, {
    groupId: risky.alternatives[0],
    leaveCurrent: false,
  });
  expect([blocked.status, await code(blocked)]).toEqual([403, 'eligibility.risk_escalated']);
  for (const s of [full, risky]) {
    expect(await statusOf(s.id)).toBe('pending');
    expect(await active(s.u, s.current)).toBe(1);
  }
});

test('dismiss emits resolved dismissed once; accept after dismiss is 409 suggestion.not_pending; other user 404', async () => {
  const { u, alternatives, id } = await placed();
  const other = await dismiss(user(), id);
  expect([other.status, await code(other)]).toEqual([404, 'suggestion.not_found']);

  expect((await dismiss(u, id)).status).toBe(204);
  const again = await dismiss(u, id);
  expect([again.status, await code(again)]).toEqual([409, 'suggestion.not_pending']);
  const late = await accept(u, id, { groupId: alternatives[0], leaveCurrent: false });
  expect([late.status, await code(late)]).toEqual([409, 'suggestion.not_pending']);
  expect(await resolved(u)).toMatchObject([
    { proposalId: id, outcome: 'dismissed', groupId: null },
  ]);
  expect(await mine(u)).toBeNull();
});

test('leaving the current group, escalation, archive and purge withdraw the pending suggestion', async () => {
  const left = await placed();
  expect(
    (await h.call(['user'], 'DELETE', `/v1/groups/${left.current}/members/me`, undefined, left.u))
      .status,
  ).toBe(204);
  const escalated = await placed();
  await withdrawSuggestions(
    { suggestions: createSuggestionStore(h.db), clock: () => new Date() },
    escalated.u,
  );
  const archived = await placed();
  expect((await h.admin$('DELETE', `/v1/groups/${archived.current}`)).status).toBe(204);
  const purged = await placed();
  await h.db.$transaction((tx) =>
    purgeUser(
      {
        directory: createUserDirectory(tx),
        groups: createGroupStore(tx),
        support: createSupportStore(tx),
        clock: () => new Date(),
        purge: createUserPurge(tx),
      },
      purged.u,
    ),
  );

  for (const s of [left, escalated, archived]) {
    expect(await statusOf(s.id)).toBe('withdrawn');
    expect(await resolved(s.u)).toMatchObject([
      { proposalId: s.id, outcome: 'withdrawn', groupId: null },
    ]);
    expect(await mine(s.u)).toBeNull();
  }
  expect(await statusOf(purged.id)).toBeUndefined();
  expect(await resolved(purged.u)).toEqual([]);
});

test('a suggestion whose alternatives are all archived is withdrawn on read', async () => {
  const { u, alternatives, id } = await placed();
  expect((await h.admin$('DELETE', `/v1/groups/${alternatives[0]}`)).status).toBe(204);
  expect(await mine(u)).toBeNull();
  expect(await statusOf(id)).toBe('withdrawn');
  expect(await resolved(u)).toMatchObject([{ proposalId: id, outcome: 'withdrawn' }]);
});

test('risk escalation withdraws a pending suggestion; a proposal in flight behind it is stored withdrawn', async () => {
  const { u, current, alternatives, id } = await placed();
  const before = new Date(Date.now() - 60_000);
  await h.escalate(u);
  await waitFor(async () => (await statusOf(id)) === 'withdrawn');
  expect(await resolved(u)).toMatchObject([{ proposalId: id, outcome: 'withdrawn' }]);

  const late = await proposed(u, current, alternatives, before);
  expect(await statusOf(late)).toBe('withdrawn');
  expect(await mine(u)).toBeNull();
  const fresh = await proposed(u, current, alternatives, new Date(Date.now() + 60_000));
  expect(await statusOf(fresh)).toBe('pending');
});

test('accept with leaveCurrent swaps the seat for a member at the group limit', async () => {
  const u = eligible();
  const [current, other, third, target] = await Promise.all([
    create(),
    create(),
    create(),
    create(),
  ]);
  for (const g of [current, other, third]) expect((await join(u, g)).status).toBe(201);
  const id = await proposed(u, current, [target]);
  const keep = await accept(u, id, { groupId: target, leaveCurrent: false });
  expect([keep.status, await code(keep)]).toEqual([409, 'group.limit_reached']);
  expect((await accept(u, id, { groupId: target, leaveCurrent: true })).status).toBe(200);
  expect(await active(u, target)).toBe(1);
  expect(await active(u, current)).toBe(0);
  expect(await active(u, other)).toBe(1);
});

test('companion risk: level 1 opens nothing, level 2 opens a companion thread and keeps the suggestion, level 3 re-alerts', async () => {
  const { u, id } = await placed();
  const done = async (eventId: string) =>
    (await h.count(
      'select count(*) as n from kit.processed_event where event_id = $1::uuid',
      eventId,
    )) > 0;
  const low = await h.flag(u, 1);
  await waitFor(() => done(low.id));
  expect(await h.count('select count(*) as n from support_thread where member_id = $1', u)).toBe(0);

  const mid = await h.flag(u, 2);
  await waitFor(() => done(mid.id));
  const row = () =>
    h.db.$queryRawUnsafe<Array<{ reason: string; level: number; assessment_id: string | null }>>(
      'select reason, level, assessment_id from support_thread where member_id = $1',
      u,
    );
  expect(await row()).toEqual([{ reason: 'companion', level: 2, assessment_id: null }]);
  expect(await statusOf(id)).toBe('pending');

  const high = await h.flag(u, 3, new Date(Date.now() + 1000).toISOString());
  await waitFor(() => done(high.id));
  expect((await row())[0]!.level).toBe(3);
  expect((await h.events(u)).filter((e) => e.type === 'groups.support.opened.v1')).toHaveLength(2);
  expect(await statusOf(id)).toBe('pending');
});

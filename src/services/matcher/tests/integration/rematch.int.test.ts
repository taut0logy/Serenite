import { randomUUID } from 'node:crypto';
import {
  AssessmentCompleted,
  GroupChanged,
  MembershipJoined,
  MembershipLeft,
  RematchResolved,
  RematchTick,
  UserDeleted,
} from '@serenite/contracts';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import {
  completedData,
  DAY,
  groupData,
  joinedData,
  leftData,
  newId,
  startMatcher,
  type Harness,
} from './harness.js';

let h: Harness;
beforeAll(async () => {
  h = await startMatcher('matcher_int_rematch');
});
afterAll(async () => {
  await h.stop();
});
beforeEach(async () => {
  await h.reset();
});

const FAR = { depression: -2 };
const NEAR = { depression: 2 };
const BASIS_AT = new Date('2026-12-01T00:00:00Z');
let versions = 0;
const nextVersion = () => ++versions;

const complete = (
  userId: string,
  over: Parameters<typeof completedData>[1] = {},
  version = nextVersion(),
) =>
  h.sendAndWait(AssessmentCompleted, {
    subject: userId,
    aggregateVersion: version,
    data: completedData(userId, over),
  });
const group = (groupId: string, over: Parameters<typeof groupData>[1] = {}) =>
  h.sendAndWait(GroupChanged, {
    subject: groupId,
    aggregateVersion: nextVersion(),
    data: groupData(groupId, over),
  });
const join = (groupId: string, userId: string) =>
  h.sendAndWait(MembershipJoined, {
    subject: userId,
    aggregateVersion: nextVersion() * 2 - 1,
    data: joinedData(groupId, userId, BASIS_AT),
  });
const leave = (groupId: string, userId: string) =>
  h.sendAndWait(MembershipLeft, {
    subject: userId,
    aggregateVersion: nextVersion() * 2,
    data: leftData(groupId, userId),
  });
const resolve = (proposalId: string, userId: string, outcome: 'dismissed' | 'withdrawn') =>
  h.sendAndWait(RematchResolved, {
    subject: userId,
    aggregateVersion: 1,
    data: { proposalId, userId, outcome, groupId: null, resolvedAt: h.clock().toISOString() },
  });
const tick = () =>
  h.sendAndWait(RematchTick, {
    subject: 'tick',
    aggregateVersion: 1,
    data: { at: h.clock().toISOString() },
  });
const proposed = (userId: string) =>
  h.db.$queryRawUnsafe<Array<{ data: { proposalId: string; trigger: string; domains: string[] } }>>(
    "select envelope->'data' as data from kit.outbox_event where subject = $1 and type = 'matcher.rematch.proposed.v1' order by created_at",
    userId,
  );

// A member whose basis is MINIMAL in a group far from them, with a better group available.
async function placed(over: { current?: Parameters<typeof groupData>[1] } = {}) {
  const [u, current, better] = [newId('user'), randomUUID(), randomUUID()];
  await group(current, { seed: FAR, ...over.current });
  await group(better, { seed: NEAR });
  await complete(u, { at: BASIS_AT, band: 'MINIMAL', thetas: NEAR });
  await join(current, u);
  return { u, current, better };
}

test('exit: a band change for a member produces exactly one rematch.proposed; a replay of the same assessment adds none', async () => {
  const { u, current, better } = await placed();
  expect(await proposed(u)).toEqual([]);

  const version = nextVersion();
  const second = { at: new Date(), band: 'MILD', thetas: NEAR };
  await complete(u, second, version);
  const [only] = await proposed(u);
  expect(only!.data).toMatchObject({ trigger: 'assessment', domains: ['depression'] });
  expect(await h.n('select count(*) as n from rematch_proposal where user_id = $1', u)).toBe(1);
  const event = (
    await h.db.$queryRawUnsafe<Array<{ data: Record<string, unknown> }>>(
      "select envelope->'data' as data from kit.outbox_event where subject = $1 and type = 'matcher.rematch.proposed.v1'",
      u,
    )
  )[0]!.data;
  expect(event).toMatchObject({ currentGroupId: current });
  expect((event['alternatives'] as Array<{ groupId: string }>)[0]!.groupId).toBe(better);

  await complete(u, second, version);
  await complete(u, { ...second, band: 'MILD' }, nextVersion());
  expect(await proposed(u)).toHaveLength(1);
});

test('exit: dismissal suppresses another assessment proposal for 30 days; after 31 days the tick proposes again', async () => {
  const { u } = await placed();
  await complete(u, { at: new Date(), band: 'MILD', thetas: NEAR });
  const [first] = await proposed(u);
  await resolve(first!.data.proposalId, u, 'dismissed');
  expect(await h.n('select count(*) as n from rematch_cooldown where user_id = $1', u)).toBe(1);

  await complete(u, { at: new Date(), band: 'MILD', thetas: NEAR });
  h.advance(29 * DAY);
  await tick();
  expect(await proposed(u)).toHaveLength(1);

  h.advance(2 * DAY);
  await tick();
  const all = await proposed(u);
  expect(all).toHaveLength(2);
  expect(all[1]!.data.proposalId).not.toBe(first!.data.proposalId);
});

test('withdrawn closes the proposal without a cooldown', async () => {
  const { u } = await placed();
  await complete(u, { at: new Date(), band: 'MILD', thetas: NEAR });
  const [first] = await proposed(u);
  await resolve(first!.data.proposalId, u, 'withdrawn');
  await resolve(randomUUID(), u, 'dismissed');
  expect(await h.n("select count(*) as n from rematch_proposal where status = 'withdrawn'")).toBe(
    1,
  );
  expect(await h.n('select count(*) as n from rematch_cooldown')).toBe(0);
  await tick();
  expect(await proposed(u)).toHaveLength(2);
});

test('escalated member gets no proposal from any trigger', async () => {
  const { u } = await placed();
  await complete(u, { at: new Date(), band: 'MILD', thetas: NEAR, escalated: true });
  await tick();
  await complete(u, { at: new Date(), band: 'MILD', thetas: NEAR });
  await tick();
  expect(await proposed(u)).toEqual([]);

  h.advance(8 * DAY);
  await tick();
  expect(await proposed(u)).toHaveLength(1);
});

test('member left leaves the group at 2 after it had 3: remaining members evaluated with group_small; a new group of 2 never triggers', async () => {
  const [current, better, fresh] = [randomUUID(), randomUUID(), randomUUID()];
  await group(current, { seed: FAR });
  await group(better, { seed: NEAR });
  await group(fresh, { seed: FAR });
  const members = [newId('user'), newId('user'), newId('user')];
  const pair = [newId('user'), newId('user')];
  for (const u of [...members, ...pair]) {
    await complete(u, { at: BASIS_AT, thetas: NEAR });
  }
  for (const u of members) await join(current, u);
  for (const u of pair) await join(fresh, u);

  await leave(fresh, pair[0]!);
  await tick();
  expect(await proposed(pair[1]!)).toEqual([]);

  await leave(current, members[2]!);
  for (const u of members.slice(0, 2)) {
    expect((await proposed(u)).map((p) => p.data.trigger)).toEqual(['group_small']);
  }
  expect(await proposed(members[2]!)).toEqual([]);
});

test('a member purged before their left event still lets the others be checked for group_small', async () => {
  const [current, better] = [randomUUID(), randomUUID()];
  await group(current, { seed: FAR });
  await group(better, { seed: NEAR });
  const members = [newId('user'), newId('user'), newId('user')];
  for (const u of members) await complete(u, { at: BASIS_AT, thetas: NEAR });
  for (const u of members) await join(current, u);
  await h.sendAndWait(UserDeleted, {
    subject: members[2]!,
    aggregateVersion: 1,
    data: { userId: members[2]! },
  });
  await leave(current, members[2]!);
  for (const u of members.slice(0, 2)) {
    expect((await proposed(u)).map((p) => p.data.trigger)).toEqual(['group_small']);
  }
  expect(await h.n('select count(*) as n from membership where user_id = $1', members[2]!)).toBe(0);
});

test('facilitator missing 15 days: tick proposes for members of a lead-required group', async () => {
  const lead = (days: number) => ({
    maxBand: 'MODERATE' as const,
    facilitatorMissingSince: new Date(h.clock().getTime() - days * DAY).toISOString(),
  });
  const a = await placed({ current: lead(10) });
  await tick();
  expect(await proposed(a.u)).toEqual([]);
  h.advance(5 * DAY);
  await tick();
  expect((await proposed(a.u)).map((p) => p.data.trigger)).toEqual(['facilitator_missing']);
});

test('purge removes proposals and cooldowns; the tombstone blocks a second purged event', async () => {
  const { u } = await placed();
  await complete(u, { at: new Date(), band: 'MILD', thetas: NEAR });
  await resolve((await proposed(u))[0]!.data.proposalId, u, 'dismissed');
  const remove = () =>
    h.sendAndWait(UserDeleted, { subject: u, aggregateVersion: 1, data: { userId: u } });
  await remove();
  for (const table of ['rematch_proposal', 'rematch_cooldown', 'purged_user']) {
    expect(await h.n(`select count(*) as n from ${table} where user_id = $1`, u)).toBe(
      table === 'purged_user' ? 1 : 0,
    );
  }
  await h.db.$executeRawUnsafe('delete from kit.outbox_event where subject = $1', u);
  await remove();
  expect(await h.n('select count(*) as n from kit.outbox_event where subject = $1', u)).toBe(0);
});

test('tick evaluates many users, each in its own transaction; a second tick adds nothing', async () => {
  const better = randomUUID();
  await group(better, { seed: NEAR });
  const users = Array.from({ length: 40 }, () => newId('user'));
  for (const u of users) {
    const current = randomUUID();
    await group(current, { seed: FAR });
    await complete(u, { at: BASIS_AT, band: 'MINIMAL', thetas: NEAR });
    await join(current, u);
    await complete(u, { at: new Date(), band: 'MILD', thetas: NEAR });
  }
  await h.db.$executeRawUnsafe(
    "update rematch_proposal set status = 'withdrawn', resolved_at = now()",
  );
  await tick();
  expect(await h.n("select count(*) as n from rematch_proposal where status = 'open'")).toBe(40);
  await tick();
  expect(await h.n('select count(*) as n from rematch_proposal')).toBe(80);
});

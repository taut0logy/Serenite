import { randomUUID } from 'node:crypto';
import {
  AssessmentCompleted,
  GroupChanged,
  MembershipJoined,
  MembershipLeft,
} from '@serenite/contracts';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import {
  completedData,
  groupData,
  joinedData,
  leftData,
  newId,
  startMatcher,
  type Harness,
} from './harness.js';

let h: Harness;
beforeAll(async () => {
  h = await startMatcher('matcher_int_proj');
});
afterAll(async () => {
  await h.stop();
});
beforeEach(async () => {
  await h.reset();
});

const complete = (userId: string, version: number, data = completedData(userId)) =>
  h.sendAndWait(AssessmentCompleted, { subject: userId, aggregateVersion: version, data });
const group = (groupId: string, over: Parameters<typeof groupData>[1] = {}, version = 1) =>
  h.sendAndWait(GroupChanged, {
    subject: groupId,
    aggregateVersion: version,
    data: groupData(groupId, over),
  });
const firstGroup = async (userId: string) =>
  (await h.recommendations(userId)).body.items[0]?.groupId;

test('exit: recommendations change after a new profile.assessment.completed.v1 for the user', async () => {
  const [u, a, b] = [newId('user'), randomUUID(), randomUUID()];
  await group(a, { seed: { depression: 3 } });
  await group(b, { seed: { social: 3, selfWorth: 3 } });
  await complete(u, 1, completedData(u, { thetas: { depression: 3 } }));
  const first = await h.recommendations(u);
  expect(first.body.status).toBe('ok');
  expect(first.body.items.map((i) => i.groupId)).toEqual([a, b]);
  expect(first.body.items[0]!.reasons).toEqual(['depression']);

  await complete(u, 2, completedData(u, { thetas: { social: 3, selfWorth: 3 } }));
  expect(await firstGroup(u)).toBe(b);
});

test('an older assessment version arriving late does not replace the newer projection', async () => {
  const [u, a, b] = [newId('user'), randomUUID(), randomUUID()];
  await group(a, { seed: { depression: 3 } });
  await group(b, { seed: { social: 3, selfWorth: 3 } });
  await complete(u, 2, completedData(u, { thetas: { social: 3, selfWorth: 3 } }));
  await complete(u, 1, completedData(u, { thetas: { depression: 3 } }));
  expect(await firstGroup(u)).toBe(b);
  expect(await h.n('select version as n from user_profile where user_id = $1', u)).toBe(2);
});

test('a pending basis is filled by the next completed assessment, a copied one is kept', async () => {
  const [u, g] = [newId('user'), randomUUID()];
  await group(g);
  await complete(u, 1);
  const soon = new Date(Date.now() + 60_000);
  await h.sendAndWait(MembershipJoined, {
    subject: u,
    aggregateVersion: 100,
    data: joinedData(g, u, soon),
  });
  const basis = () =>
    h.db.$queryRawUnsafe<Array<{ basis_vector: unknown }>>(
      'select basis_vector from membership where user_id = $1',
      u,
    );
  expect((await basis())[0]!.basis_vector).toBeNull();
  await complete(u, 2, completedData(u, { thetas: { sleep: 2 }, at: soon }));
  expect((await basis())[0]!.basis_vector).toEqual([0, 0, 0, 2, 0, 0]);
});

test('left before joined (late joined older than the left) leaves no membership; replayed events change nothing', async () => {
  const [u, g] = [newId('user'), randomUUID()];
  await group(g);
  await complete(u, 1);
  await h.sendAndWait(MembershipLeft, {
    subject: u,
    aggregateVersion: 2000,
    data: leftData(g, u),
  });
  const joined = joinedData(g, u);
  await h.sendAndWait(MembershipJoined, { subject: u, aggregateVersion: 1000, data: joined });
  const rows = () =>
    h.db.$queryRawUnsafe<unknown[]>('select * from membership where user_id = $1', u);
  const [row] = (await rows()) as Array<{ active: boolean; version: bigint }>;
  expect(row).toMatchObject({ active: false, version: 2000n });
  expect(await h.n('select count(*) as n from membership where active')).toBe(0);
  expect(await firstGroup(u)).toBe(g);

  const before = await rows();
  await h.sendAndWait(MembershipJoined, { subject: u, aggregateVersion: 1000, data: joined });
  await h.sendAndWait(MembershipLeft, { subject: u, aggregateVersion: 2000, data: leftData(g, u) });
  expect(await rows()).toEqual(before);
});

test('rejoining after a leave takes a fresh active membership with a new basis', async () => {
  const [u, g] = [newId('user'), randomUUID()];
  await group(g);
  await complete(u, 1, completedData(u, { thetas: { anxiety: 1 } }));
  await h.sendAndWait(MembershipJoined, {
    subject: u,
    aggregateVersion: 10,
    data: joinedData(g, u, new Date(0)),
  });
  await h.sendAndWait(MembershipLeft, { subject: u, aggregateVersion: 20, data: leftData(g, u) });
  await h.sendAndWait(MembershipJoined, {
    subject: u,
    aggregateVersion: 30,
    data: joinedData(g, u, new Date(0)),
  });
  const [row] = await h.db.$queryRawUnsafe<Array<{ active: boolean; basis_vector: unknown }>>(
    'select active, basis_vector from membership where user_id = $1',
    u,
  );
  expect(row).toEqual({ active: true, basis_vector: [0, 1, 0, 0, 0, 0] });
});

test('reached_floor is set when the active count reaches the floor and stays set', async () => {
  const g = randomUUID();
  await group(g);
  const users = [newId('user'), newId('user'), newId('user')];
  const floor = () =>
    h.n('select count(*) as n from group_profile where group_id = $1 and reached_floor', g);
  for (const [i, u] of users.entries()) {
    expect(await floor()).toBe(0);
    await h.sendAndWait(MembershipJoined, {
      subject: u,
      aggregateVersion: 10 + i,
      data: joinedData(g, u),
    });
  }
  expect(await floor()).toBe(1);
  await h.sendAndWait(MembershipLeft, {
    subject: users[0]!,
    aggregateVersion: 99,
    data: leftData(g, users[0]!),
  });
  await group(g, {}, 2);
  expect(await floor()).toBe(1);
});

import { randomUUID } from 'node:crypto';
import { AssessmentCompleted, GroupChanged, MembershipJoined } from '@serenite/contracts';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import {
  completedData,
  DAY,
  groupData,
  joinedData,
  newId,
  startMatcher,
  type Harness,
} from './harness.js';

let h: Harness;
beforeAll(async () => {
  h = await startMatcher('matcher_int_recs');
});
afterAll(async () => {
  await h.stop();
});
beforeEach(async () => {
  await h.reset();
});

const complete = (userId: string, version: number, data = completedData(userId)) =>
  h.sendAndWait(AssessmentCompleted, { subject: userId, aggregateVersion: version, data });
const group = (groupId: string, over: Parameters<typeof groupData>[1] = {}) =>
  h.sendAndWait(GroupChanged, {
    subject: groupId,
    aggregateVersion: 1,
    data: groupData(groupId, over),
  });
const join = (groupId: string, userId: string, version = 10) =>
  h.sendAndWait(MembershipJoined, {
    subject: userId,
    aggregateVersion: version,
    data: joinedData(groupId, userId),
  });
const ids = async (userId: string) =>
  (await h.recommendations(userId)).body.items.map((i) => i.groupId);

test('escalated user is paused; benign retake within 7 days still paused; no assessment is no_assessment', async () => {
  const [u, g] = [newId('user'), randomUUID()];
  await group(g);
  expect((await h.recommendations(u)).body).toEqual({ status: 'no_assessment', items: [] });

  await complete(u, 1, completedData(u, { escalated: true, at: new Date(Date.now() - 3 * DAY) }));
  expect((await h.recommendations(u)).body).toEqual({ status: 'paused', items: [] });
  await complete(u, 2, completedData(u));
  expect((await h.recommendations(u)).body.status).toBe('paused');

  const old = newId('user');
  await complete(
    old,
    1,
    completedData(old, { escalated: true, at: new Date(Date.now() - 8 * DAY) }),
  );
  await complete(old, 2, completedData(old));
  expect(await ids(old)).toEqual([g]);
});

test('ineligible groups never listed: band out of range, full, lead missing, archived, already a member; three memberships is limit_reached', async () => {
  const u = newId('user');
  const [ok, range, full, noLead, archived, mine] = Array.from({ length: 6 }, () => randomUUID());
  await complete(u, 1, completedData(u, { band: 'MILD' }));
  await group(ok!);
  await group(range!, { minBand: 'MODERATE', maxBand: 'SEVERE', facilitatorId: 'f1' });
  await group(full!, { capacity: 3 });
  for (const other of [1, 2, 3]) await join(full!, newId('user'), other);
  await group(noLead!, { minBand: 'MILD', maxBand: 'MODERATE' });
  await group(archived!, { status: 'archived' });
  await group(mine!);
  await join(mine!, u);
  const res = await h.recommendations(u);
  expect(res.body.items.map((i) => i.groupId)).toEqual([ok]);

  const [x, y] = [randomUUID(), randomUUID()];
  await group(x);
  await group(y);
  await join(x, u, 11);
  await join(y, u, 12);
  expect((await h.recommendations(u)).body).toEqual({ status: 'limit_reached', items: [] });
});

test('responses never log vectors, scores or reasons', async () => {
  const [u, g] = [newId('user'), randomUUID()];
  await group(g, { seed: { depression: 2.718 } });
  await complete(u, 1, completedData(u, { thetas: { depression: 2.718 } }));
  const res = await h.recommendations(u);
  expect(res.body.items).toHaveLength(1);
  const out = h.logs.join('\n');
  expect(out).not.toContain('2.718');
  expect(out).not.toContain('"score"');
  expect(out).not.toContain('"reasons"');
  expect(out).not.toContain('"depression"');
});

test('recommendations need a signed-in user', async () => {
  const res = await fetch(`${h.base}/v1/recommendations`);
  expect(res.status).toBe(401);
});

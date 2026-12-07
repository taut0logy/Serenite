import { randomUUID } from 'node:crypto';
import { AttendanceRecorded, MeetingEnded, MeetingStarted } from '@serenite/contracts';
import type { EligibilitySnapshot } from '@serenite/contracts';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { startGroups, waitFor, type Harness } from './harness.js';
import { addUser, code, joinGroup, makeGroup, occurrences } from './schedule-fixtures.js';

let h: Harness;
beforeAll(async () => {
  h = await startGroups('groups_int_meet');
});
afterAll(async () => {
  h.setNow(null);
  await h.stop();
});

const snapshot = (userId: string): EligibilitySnapshot => ({
  userId,
  assessmentId: randomUUID(),
  overallSeverity: 'MILD',
  riskEscalated: false,
  completedAt: new Date().toISOString(),
});
const mint = (userId: string, occurrenceId: string) =>
  h.call(['user'], 'POST', `/v1/groups/occurrences/${occurrenceId}/join-token`, undefined, userId);

async function setup() {
  const g = await makeGroup(h, { maxBand: 'MILD' });
  const [occ] = await occurrences(h, g.id);
  const user = randomUUID();
  await addUser(h, user, 'Sam Rahman');
  await joinGroup(h, user, g.id);
  h.profile.set(user, snapshot(user));
  h.setNow(new Date(Date.parse(occ!.startsAt) - 5 * 60_000));
  return { g, occ: occ!, user };
}
const session = async (groupId: string, occurrenceId: string) => {
  const res = await h.admin$('GET', `/v1/groups/${groupId}/occurrences?limit=50`);
  const items = ((await res.json()) as { items: Array<{ id: string; session: string }> }).items;
  return items.find((o) => o.id === occurrenceId)?.session;
};
const attend = (
  attendanceId: string,
  occ: { id: string },
  groupId: string,
  userId: string,
  leftAt: string | null,
) =>
  h.meet(AttendanceRecorded, attendanceId, leftAt ? 2 : 1, {
    attendanceId,
    occurrenceId: occ.id,
    groupId,
    userId,
    role: 'participant',
    joinedAt: new Date().toISOString(),
    leftAt,
  });
const rows = (userId: string) =>
  h.db.$queryRawUnsafe<Array<{ left_at: Date | null }>>(
    'select left_at from attendance_view where user_id = $1',
    userId,
  );

test('exit: meeting started then ended move the occurrence session from upcoming to live to ended', async () => {
  const { g, occ } = await setup();
  expect(await session(g.id, occ.id)).toBe('upcoming');
  await h.meet(MeetingStarted, occ.id, 1, {
    occurrenceId: occ.id,
    groupId: g.id,
    startedAt: new Date().toISOString(),
  });
  await waitFor(async () => (await session(g.id, occ.id)) === 'live');
  const view = (await (await h.admin$('GET', `/v1/groups/${g.id}`)).json()) as {
    nextOccurrence: { id: string; session: string } | null;
  };
  expect(view.nextOccurrence).toMatchObject({ id: occ.id, session: 'live' });
  await h.meet(MeetingEnded, occ.id, 2, {
    occurrenceId: occ.id,
    groupId: g.id,
    endedAt: new Date().toISOString(),
    reason: 'facilitator',
  });
  await waitFor(async () => (await session(g.id, occ.id)) === 'ended');
});

test('after ended, a member join token is 409 occurrence.ended', async () => {
  const { g, occ, user } = await setup();
  expect((await mint(user, occ.id)).status).toBe(201);
  await h.meet(MeetingEnded, occ.id, 1, {
    occurrenceId: occ.id,
    groupId: g.id,
    endedAt: new Date().toISOString(),
    reason: 'facilitator',
  });
  await waitFor(async () => (await session(g.id, occ.id)) === 'ended');
  const res = await mint(user, occ.id);
  expect([res.status, await code(res)]).toEqual([409, 'occurrence.ended']);
});

test('overlap: open attendance in an overlapping occurrence refuses occurrence.overlap; closed attendance allows at once', async () => {
  const { g, occ, user } = await setup();
  const twin = await makeGroup(h, { maxBand: 'MILD' });
  const [twinOcc] = await occurrences(h, twin.id);
  await joinGroup(h, user, twin.id);
  const id = randomUUID();
  expect((await mint(user, twinOcc!.id)).status).toBe(201);
  await attend(id, occ, g.id, user, null);
  await waitFor(async () => (await rows(user)).length === 1);
  const res = await mint(user, twinOcc!.id);
  expect([res.status, await code(res)]).toEqual([409, 'occurrence.overlap']);
  await attend(id, occ, g.id, user, new Date().toISOString());
  await waitFor(async () => (await rows(user))[0]?.left_at !== null);
  expect((await mint(user, twinOcc!.id)).status).toBe(201);
});

test('replayed and out-of-order attendance events: a close is never reopened', async () => {
  const { g, occ, user } = await setup();
  const id = randomUUID();
  await attend(id, occ, g.id, user, new Date().toISOString());
  await waitFor(async () => (await rows(user)).length === 1);
  await attend(id, occ, g.id, user, null);
  const marker = randomUUID();
  await attend(marker, occ, g.id, user, null);
  await waitFor(async () => (await rows(user)).length === 2);
  expect((await rows(user)).filter((r) => r.left_at === null)).toHaveLength(1);
});

test('purge removes attendance_view rows', async () => {
  const { g, occ, user } = await setup();
  await attend(randomUUID(), occ, g.id, user, null);
  await waitFor(async () => (await rows(user)).length === 1);
  await h.remove(user);
  await waitFor(async () => (await rows(user)).length === 0);
});

test('attendance for a purged user is not projected', async () => {
  const { g, occ, user } = await setup();
  const other = randomUUID();
  await h.db.$executeRawUnsafe('insert into purged_user (user_id) values ($1)', user);
  await attend(randomUUID(), occ, g.id, user, null);
  await attend(randomUUID(), occ, g.id, other, null);
  await waitFor(async () => (await rows(other)).length === 1);
  expect(await rows(user)).toEqual([]);
});

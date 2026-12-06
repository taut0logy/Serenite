import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { createAttendanceStore } from '../../src/infrastructure/prisma-attendance-store.js';
import { createJtiLedger } from '../../src/infrastructure/jti-ledger.js';
import { createMeetingStore } from '../../src/infrastructure/prisma-meeting-store.js';
import type { Admission } from '../../src/application/ports.js';
import { startMeetDb } from './harness.js';

let h: Awaited<ReturnType<typeof startMeetDb>>;
beforeAll(async () => void (h = await startMeetDb('meet_stores')));
afterAll(async () => h.stop());

const T0 = new Date('2026-12-07T18:00:00Z');
const at = (min: number): Date => new Date(T0.getTime() + min * 60_000);
const admission = (over: Partial<Admission> = {}): Admission => ({
  userId: 'u1',
  name: 'Ayesha',
  role: 'participant',
  occurrenceId: 'occ-1',
  groupId: 'grp-1',
  starts: T0,
  ends: at(60),
  hosted: true,
  capacity: 8,
  ...over,
});

describe('meeting store', () => {
  test('ensure is idempotent; started and ended set once and enqueue one event each', async () => {
    const meetings = createMeetingStore(h.db);
    const a = admission({ occurrenceId: 'occ-m' });
    const first = await meetings.ensure(a);
    expect(await meetings.ensure(a)).toEqual(first);
    expect(first).toMatchObject({ startedAt: null, endedAt: null, version: 0, hosted: true });

    await meetings.markStarted('occ-m', at(1), []);
    await meetings.markStarted('occ-m', at(2), []);
    expect(await meetings.due(at(61))).toHaveLength(1);
    await meetings.markEnded('occ-m', at(60), 'time_up', []);
    await meetings.markEnded('occ-m', at(61), 'facilitator', []);
    expect(await meetings.due(at(61))).toHaveLength(0);

    const m = await meetings.get('occ-m');
    expect(m).toMatchObject({
      startedAt: at(1),
      endedAt: at(60),
      endReason: 'time_up',
      version: 2,
    });
    const events = await h.events('occ-m');
    expect(events.map((e) => [e.type, e.version])).toEqual([
      ['meet.meeting.started.v1', 1],
      ['meet.meeting.ended.v1', 2],
    ]);
    expect(events[1]!.data).toEqual({
      occurrenceId: 'occ-m',
      groupId: 'grp-1',
      endedAt: at(60).toISOString(),
      reason: 'time_up',
    });
  });
});

describe('attendance store', () => {
  test('open then close twice: one close, two attendance events; lastReason reflects it', async () => {
    const a = admission({ occurrenceId: 'occ-a', userId: 'ua' });
    await createMeetingStore(h.db).ensure(a);
    const attendance = createAttendanceStore(h.db);
    expect(await attendance.lastReason('ua', 'occ-a')).toBe('none');
    const id = await attendance.open(a, at(1), []);
    expect(await attendance.lastReason('ua', 'occ-a')).toBeNull();
    expect(await attendance.close(id, at(5), 'left', [])).toBe(true);
    expect(await attendance.close(id, at(6), 'removed', [])).toBe(false);
    expect(await attendance.lastReason('ua', 'occ-a')).toBe('left');

    const events = await h.events('ua');
    expect(events.map((e) => e.data['leftAt'])).toEqual([null, at(5).toISOString()]);
    expect(events[1]!.data).toMatchObject({
      attendanceId: id,
      groupId: 'grp-1',
      role: 'participant',
    });
  });

  test('boot closeAllOpen marks open rows restart and publishes their close', async () => {
    const attendance = createAttendanceStore(h.db);
    const a = admission({ occurrenceId: 'occ-r', userId: 'ur1' });
    await createMeetingStore(h.db).ensure(a);
    await attendance.open(a, at(1), []);
    await attendance.open({ ...a, userId: 'ur2', role: 'facilitator' }, at(2), []);
    expect(await attendance.closeAllOpen(at(10), 'restart', [])).toBe(2);
    expect(await attendance.closeAllOpen(at(11), 'restart', [])).toBe(0);
    expect(await attendance.lastReason('ur1', 'occ-r')).toBe('restart');
    const closes = await h.events('ur2');
    expect(closes[1]!.data).toMatchObject({ role: 'facilitator', leftAt: at(10).toISOString() });
  });

  test('purge removes a user attendance and their pending events', async () => {
    const attendance = createAttendanceStore(h.db);
    await attendance.purge('ua', []);
    expect(await attendance.lastReason('ua', 'occ-a')).toBe('none');
    expect(await h.events('ua')).toHaveLength(0);
  });
});

describe('jti ledger', () => {
  test('prune drops only tokens expired for over a minute', async () => {
    const ledger = createJtiLedger(h.db);
    const old = '00000000-0000-4000-8000-000000000001';
    const fresh = '00000000-0000-4000-8000-000000000002';
    await ledger.consume(old, at(0));
    await ledger.consume(fresh, at(10));
    expect(await ledger.prune(at(5))).toBe(1);
    expect(await ledger.consume(fresh, at(10))).toBe(false);
  });
});

describe('ordering and windows', () => {
  test('attendance versions strictly increase per user even on ties and clock steps back', async () => {
    const a = admission({ occurrenceId: 'occ-v', userId: 'uv' });
    await createMeetingStore(h.db).ensure(a);
    const attendance = createAttendanceStore(h.db);
    const id = await attendance.open(a, at(1), []);
    await attendance.close(id, at(1), 'left', []);
    const id2 = await attendance.open(a, at(0), []);
    await attendance.closeAllOpen(at(0), 'restart', []);
    expect(id2).toBeDefined();
    const versions = (await h.events('uv')).map((e) => e.version);
    expect(versions).toHaveLength(4);
    versions.slice(1).forEach((v, i) => expect(v).toBeGreaterThan(versions[i]!));
  });

  test('ensure takes hosted and end time from a newer token until the meeting starts', async () => {
    const meetings = createMeetingStore(h.db);
    const a = admission({ occurrenceId: 'occ-e', hosted: false });
    await meetings.ensure(a);
    const moved = await meetings.ensure({ ...a, hosted: true, ends: at(90) });
    expect(moved).toMatchObject({ hosted: true, endsAt: at(90) });
    await meetings.markStarted('occ-e', at(1), []);
    const late = await meetings.ensure({ ...a, hosted: false, ends: at(30) });
    expect(late).toMatchObject({ hosted: true, endsAt: at(90) });
  });
});

describe('one open attendance per user', () => {
  test('two parallel opens for one user leave exactly one open row', async () => {
    const store = createAttendanceStore(h.db);
    await createMeetingStore(h.db).ensure(admission({ occurrenceId: 'occ-race' }));
    const results = await Promise.allSettled(
      [1, 2].map(() =>
        store.open(admission({ occurrenceId: 'occ-race', userId: 'u-race' }), T0, []),
      ),
    );
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    const open = await h.db.attendance.count({ where: { userId: 'u-race', leftAt: null } });
    expect(open).toBe(1);
    expect(await h.events('u-race')).toHaveLength(1);
    const lost = results.find((r) => r.status === 'rejected');
    expect(lost).toMatchObject({ reason: { code: 'meet.already_in_meeting' } });
  });

  test('closeOpenOf closes only that users open row, once, and publishes the close', async () => {
    const store = createAttendanceStore(h.db);
    await createMeetingStore(h.db).ensure(admission({ occurrenceId: 'occ-stale' }));
    await store.open(admission({ occurrenceId: 'occ-stale', userId: 'u-stale' }), T0, []);
    await store.open(admission({ occurrenceId: 'occ-stale', userId: 'u-other' }), T0, []);
    expect(await store.closeOpenOf('u-stale', at(1), 'disconnected')).toBe(1);
    expect(await store.closeOpenOf('u-stale', at(2), 'disconnected')).toBe(0);
    expect(await h.db.attendance.count({ where: { userId: 'u-other', leftAt: null } })).toBe(1);
    expect(await h.events('u-stale')).toHaveLength(2);
  });
});

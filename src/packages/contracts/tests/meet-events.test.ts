import { expect, test } from 'vitest';
import {
  AttendanceRecorded,
  EVENT_TYPE_RE,
  MeetingEnded,
  MeetingStarted,
  MeetUserPurged,
  STREAMS,
} from '../src/index.js';

const at = '2026-12-06T10:00:00.000Z';
const attendance = {
  attendanceId: 'a',
  occurrenceId: 'o',
  groupId: 'g',
  userId: 'u',
  role: 'participant',
  joinedAt: at,
  leftAt: null,
};

test('meet events reject name, text or any extra field', () => {
  const cases = [
    [MeetingStarted, { occurrenceId: 'o', groupId: 'g', startedAt: at }],
    [MeetingEnded, { occurrenceId: 'o', groupId: 'g', endedAt: at, reason: 'time_up' }],
    [AttendanceRecorded, attendance],
    [MeetUserPurged, { userId: 'u' }],
  ] as const;
  for (const [def, data] of cases) {
    expect(def.data.safeParse(data).success).toBe(true);
    for (const extra of [{ name: 'Sam' }, { text: 'hi' }, { anything: 1 }]) {
      expect(def.data.safeParse({ ...data, ...extra }).success).toBe(false);
    }
  }
  expect(MeetingEnded.data.safeParse({ ...cases[1][1], reason: 'other' }).success).toBe(false);
});

test('attendance leftAt may be null; role is facilitator or participant', () => {
  const ok = (over: object) =>
    AttendanceRecorded.data.safeParse({ ...attendance, ...over }).success;
  expect(ok({})).toBe(true);
  expect(ok({ leftAt: at, role: 'facilitator' })).toBe(true);
  expect(ok({ role: 'observer' })).toBe(false);
  expect(ok({ leftAt: undefined })).toBe(false);
});

test('every new event type matches EVENT_TYPE_RE and the MEET stream subjects', () => {
  const types = [MeetingStarted, MeetingEnded, AttendanceRecorded, MeetUserPurged];
  expect(types.map((d) => d.type)).toEqual([
    'meet.meeting.started.v1',
    'meet.meeting.ended.v1',
    'meet.attendance.recorded.v1',
    'meet.user.purged.v1',
  ]);
  for (const { type, service } of types) {
    expect(type).toMatch(EVENT_TYPE_RE);
    expect(STREAMS.find((s) => s.name === service.toUpperCase())?.subjects).toEqual([
      `${service}.>`,
    ]);
  }
});

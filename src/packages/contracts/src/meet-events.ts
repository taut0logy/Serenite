import { z } from 'zod';
import { defineEvent } from './events.js';

const id = z.string().min(1);
const at = z.iso.datetime();

const meet = <T>(aggregate: string, name: string, data: z.ZodType<T>) =>
  defineEvent({ service: 'meet', aggregate, name, version: 1, data });

export const MeetingStarted = meet(
  'meeting',
  'started',
  z.strictObject({ occurrenceId: id, groupId: id, startedAt: at }),
);

export const MeetingEnded = meet(
  'meeting',
  'ended',
  z.strictObject({
    occurrenceId: id,
    groupId: id,
    endedAt: at,
    reason: z.enum(['facilitator', 'time_up']),
  }),
);

export const AttendanceRecorded = meet(
  'attendance',
  'recorded',
  z.strictObject({
    attendanceId: id,
    occurrenceId: id,
    groupId: id,
    userId: id,
    role: z.enum(['facilitator', 'participant']),
    joinedAt: at,
    leftAt: at.nullable(),
  }),
);

export const MeetUserPurged = meet('user', 'purged', z.strictObject({ userId: id }));

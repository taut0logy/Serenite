import type { PendingEvent } from './pending-event.js';
import type { Schedule } from '../domain/recurrence.js';

export interface Occurrence {
  id: string;
  groupId: string;
  ruleVersion: number;
  slotAt: Date;
  startsAt: Date;
  endsAt: Date;
  status: 'scheduled' | 'cancelled';
  version: number;
  liveAt: Date | null;
  endedAt: Date | null;
  endReason: string | null;
}

export interface OccurrenceCursor {
  startsAt: Date;
  id: string;
}

export interface SeriesChange {
  groupId: string;
  expectedRuleVersion: number;
  schedule: Schedule | null;
  effectiveFrom: Date;
  now: Date;
  rows: Occurrence[];
  events: PendingEvent[];
}

export interface OccurrenceStore {
  get(id: string): Promise<Occurrence | null>;
  upcoming(
    groupId: string,
    now: Date,
    limit: number,
    after?: OccurrenceCursor,
  ): Promise<Occurrence[]>;
  next(groupIds: string[], now: Date): Promise<Map<string, Occurrence>>;
  // Does nothing when the group's rule version moved on.
  insertNew(groupId: string, ruleVersion: number, rows: Occurrence[]): Promise<void>;
  replaceSeries(change: SeriesChange): Promise<void>;
  reschedule(
    id: string,
    expectedVersion: number,
    startsAt: Date,
    endsAt: Date,
    events: PendingEvent[],
  ): Promise<Occurrence>;
  cancel(id: string, expectedVersion: number, events: PendingEvent[]): Promise<Occurrence>;
}

export interface MeetingProjection {
  markLive(occurrenceId: string, at: Date): Promise<void>;
  markEnded(occurrenceId: string, at: Date, reason: string): Promise<void>;
}

export interface AttendanceEntry {
  attendanceId: string;
  userId: string;
  occurrenceId: string;
  joinedAt: Date;
  leftAt: Date | null;
}

export interface AttendanceProjection {
  // A recorded leave is never undone.
  upsert(entry: AttendanceEntry): Promise<void>;
}

export interface ParticipationSource {
  activeElsewhere(userId: string, occurrence: Occurrence, now: Date): Promise<boolean>;
}

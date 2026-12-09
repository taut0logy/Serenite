import type { Band } from '@serenite/assessment-banks';
import type { Schedule } from '../domain/recurrence.js';
import type { PendingEvent } from './pending-event.js';

export interface GroupFields {
  name: string;
  description: string;
  tags: string[];
  seed: Record<string, number>;
  minBand: Band;
  maxBand: Band;
  capacity: number;
}

export interface Group extends GroupFields {
  id: string;
  facilitatorId: string | null;
  facilitatorMissingSince: Date | null;
  waitlist: boolean;
  status: 'active' | 'archived';
  schedule: Schedule | null;
  ruleVersion: number;
  effectiveFrom: Date | null;
  version: number;
}

export type GroupPatch = Partial<
  GroupFields & Pick<Group, 'facilitatorId' | 'facilitatorMissingSince' | 'status' | 'waitlist'>
>;

export interface PageCursor {
  name: string;
  id: string;
}

export interface GroupStore {
  create(group: Group, events: PendingEvent[]): Promise<void>;
  // A non-null facilitatorId must be a projected facilitator, checked under the user lock.
  update(
    id: string,
    expectedVersion: number,
    patch: GroupPatch,
    events: PendingEvent[],
  ): Promise<void>;
  // False when the group is unknown or already archived; also ends its memberships.
  archive(id: string, now: Date, events: (locked: Group) => PendingEvent[]): Promise<boolean>;
  get(id: string): Promise<Group | null>;
  page(limit: number, cursor?: PageCursor, ids?: string[]): Promise<Group[]>;
  ledBy(facilitatorId: string): Promise<Group[]>;
  scheduled(id?: string): Promise<Group[]>;
}

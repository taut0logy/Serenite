import type { Band } from '@serenite/assessment-banks';
import type { EventDef } from '@serenite/contracts';

export type Clock = () => Date;

export interface PendingEvent {
  def: EventDef<never>;
  data: never;
}

// Validating at the source makes a field leaking into a strict event fail here.
export const pending = <T>(def: EventDef<T>, data: T): PendingEvent =>
  ({ def, data: def.data.parse(data) }) as unknown as PendingEvent;

export type GroupErrorCode =
  | 'group.not_found'
  | 'group.version_conflict'
  | 'group.capacity_below_members'
  | 'group.not_a_facilitator'
  | 'group.invalid_schedule'
  | 'request.invalid';

export class GroupError extends Error {
  constructor(readonly code: GroupErrorCode) {
    super(code);
  }
}

export class VersionConflictError extends GroupError {
  constructor() {
    super('group.version_conflict');
  }
}

export class CapacityBelowMembersError extends GroupError {
  constructor() {
    super('group.capacity_below_members');
  }
}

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
  status: 'active' | 'archived';
  version: number;
}

export type GroupPatch = Partial<
  GroupFields & Pick<Group, 'facilitatorId' | 'facilitatorMissingSince' | 'status'>
>;

export interface PageCursor {
  name: string;
  id: string;
}

export interface GroupStore {
  create(group: Group, events: PendingEvent[]): Promise<void>;
  // Throws VersionConflictError and CapacityBelowMembersError; a non-null facilitatorId must
  // belong to a projected facilitator (group.not_a_facilitator), checked under the user lock.
  update(
    id: string,
    expectedVersion: number,
    patch: GroupPatch,
    events: PendingEvent[],
  ): Promise<void>;
  // Builds the events from the locked row; false when the group is unknown or already archived.
  archive(id: string, events: (locked: Group) => PendingEvent[]): Promise<boolean>;
  get(id: string): Promise<Group | null>;
  // Active groups in (name, id) order, one page of `limit` rows.
  page(limit: number, cursor?: PageCursor, ids?: string[]): Promise<Group[]>;
  ledBy(facilitatorId: string): Promise<Group[]>;
}

export interface DirectoryUpdate {
  userId: string;
  name?: { value: string; version: number };
  roles?: { value: string[]; version: number };
}

export interface UserDirectory {
  // Ignores a value whose version is not newer; true when roles lost `facilitator`.
  apply(update: DirectoryUpdate): Promise<{ lostFacilitator: boolean }>;
  name(userId: string): Promise<string | null>;
  facilitators(): Promise<Array<{ userId: string; name: string }>>;
}

export interface UserDataPurge {
  // Deletes everything held for the user and enqueues the events once.
  purge(userId: string, events: PendingEvent[]): Promise<void>;
}

export interface GroupDeps {
  groups: GroupStore;
  directory: UserDirectory;
  clock: Clock;
  newId: () => string;
}

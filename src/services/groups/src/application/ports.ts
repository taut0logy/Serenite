import type { Band } from '@serenite/assessment-banks';
import type { EligibilitySnapshot, EventDef, JoinTokenClaims } from '@serenite/contracts';
import type { GroupFacts, Ineligibility } from '@serenite/matching';
import type { Schedule } from '../domain/recurrence.js';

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
  | 'group.not_member'
  | 'group.facilitator_required'
  | 'occurrence.not_found'
  | 'occurrence.cancelled'
  | 'occurrence.not_open'
  | 'occurrence.ended'
  | 'occurrence.overlap'
  | 'occurrence.past'
  | 'eligibility.risk_escalated'
  | 'eligibility.assessment_required'
  | 'eligibility.unavailable'
  | 'suggestion.not_found'
  | 'suggestion.not_pending'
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

export class JoinRefusedError extends Error {
  constructor(readonly reason: Ineligibility) {
    super(reason);
  }
}

export class EligibilityUnavailableError extends GroupError {
  constructor() {
    super('eligibility.unavailable');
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
  schedule: Schedule | null;
  ruleVersion: number;
  effectiveFrom: Date | null;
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
  // Also ends the group's memberships (reason group_archived) at `now`.
  archive(id: string, now: Date, events: (locked: Group) => PendingEvent[]): Promise<boolean>;
  get(id: string): Promise<Group | null>;
  // Active groups in (name, id) order, one page of `limit` rows.
  page(limit: number, cursor?: PageCursor, ids?: string[]): Promise<Group[]>;
  ledBy(facilitatorId: string): Promise<Group[]>;
  // Active groups that have a rule, all or one.
  scheduled(id?: string): Promise<Group[]>;
}

export interface Occurrence {
  id: string;
  groupId: string;
  ruleVersion: number;
  slotAt: Date;
  startsAt: Date;
  endsAt: Date;
  status: 'scheduled' | 'cancelled';
  version: number;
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
}

// Every write locks the group row (or the occurrence row) and enqueues the occurrence events.
export interface OccurrenceStore {
  get(id: string): Promise<Occurrence | null>;
  // Sessions that have not ended, cancelled ones included, soonest first.
  upcoming(
    groupId: string,
    now: Date,
    limit: number,
    after?: OccurrenceCursor,
  ): Promise<Occurrence[]>;
  next(groupIds: string[], now: Date): Promise<Map<string, Occurrence>>;
  // Stores slots not stored yet; does nothing when the group's rule version moved on.
  insertNew(groupId: string, ruleVersion: number, rows: Occurrence[]): Promise<void>;
  // Cancels unstarted sessions from effectiveFrom, stores the rule and the new rows.
  // Throws VersionConflictError when the rule version is not the expected one.
  replaceSeries(change: SeriesChange): Promise<void>;
  // Both throw VersionConflictError when the row changed since it was read.
  reschedule(
    id: string,
    expectedVersion: number,
    startsAt: Date,
    endsAt: Date,
  ): Promise<Occurrence>;
  cancel(id: string, expectedVersion: number): Promise<Occurrence>;
}

export interface Actor {
  userId: string;
  roles: string[];
}

export interface TokenSigner {
  sign(claims: JoinTokenClaims): Promise<string>;
}

export interface JoinTokenLog {
  record(entry: {
    jti: string;
    userId: string;
    occurrenceId: string;
    issuedAt: Date;
  }): Promise<void>;
}

export interface ParticipationSource {
  // True when the user was given a token in the last 10 minutes for another overlapping session.
  activeElsewhere(userId: string, occurrence: Occurrence, now: Date): Promise<boolean>;
}

export interface DirectoryUpdate {
  userId: string;
  name?: { value: string; version: number };
  roles?: { value: string[]; version: number };
}

export interface UserDirectory {
  // Ignores a value whose version is not newer; true when roles lost `facilitator`.
  apply(update: DirectoryUpdate): Promise<{ lostFacilitator: boolean; lostStaff: boolean }>;
  name(userId: string): Promise<string | null>;
  names(userIds: string[]): Promise<Map<string, string>>;
  facilitators(): Promise<Array<{ userId: string; name: string }>>;
}

export interface UserDataPurge {
  // Deletes everything held for the user, ends their memberships (reason deleted) and enqueues the events once.
  purge(userId: string, now: Date, events: PendingEvent[]): Promise<void>;
}

export interface EligibilitySource {
  // Null when the user has no completed assessment; throws EligibilityUnavailableError otherwise.
  get(userId: string): Promise<EligibilitySnapshot | null>;
}

export interface ActiveMembership {
  groupId: string;
  joinedAt: Date;
}

export interface MembershipStore {
  // Locks user then group; `decide` sees facts read under both locks and may refuse.
  join(req: {
    id: string;
    userId: string;
    groupId: string;
    now: Date;
    snapshot: EligibilitySnapshot;
    decide: (facts: {
      groupCount: number;
      isMember: boolean;
      group: GroupFacts;
    }) => Ineligibility | null;
  }): Promise<ActiveMembership & { id: string }>;
  // Throws group.not_member when the user has no active membership.
  leave(userId: string, groupId: string, now: Date, reason?: 'left' | 'rematched'): Promise<void>;
  mine(userId: string): Promise<ActiveMembership[]>;
  counts(groupIds: string[]): Promise<Map<string, number>>;
  isActive(userId: string, groupId: string): Promise<boolean>;
}

export interface GroupDeps {
  groups: GroupStore;
  directory: UserDirectory;
  memberships: MembershipStore;
  occurrences: OccurrenceStore;
  clock: Clock;
  newId: () => string;
}

export interface JoinDeps extends GroupDeps {
  eligibility: EligibilitySource;
}

export interface Suggestion {
  id: string;
  userId: string;
  currentGroupId: string;
  trigger: 'assessment' | 'group_small' | 'facilitator_missing';
  alternatives: Array<{ groupId: string; score: number }>;
  domains: string[];
}

export interface SuggestionStore {
  // Stores it pending, or withdrawn (and says so) when the user holds another or has left the current group.
  store(s: Suggestion, createdAt: Date, now: Date): Promise<void>;
  pending(userId: string): Promise<Suggestion | null>;
  // Null when unknown or not the user's; status says whether it can still be acted on.
  get(id: string, userId: string): Promise<(Suggestion & { status: string }) | null>;
  // False when it was no longer pending.
  resolve(
    id: string,
    outcome: 'accepted' | 'dismissed',
    groupId: string | null,
    now: Date,
  ): Promise<boolean>;
  // Withdraws the user's pending suggestion, only one for `currentGroupId` when given.
  withdraw(userId: string, now: Date, currentGroupId?: string): Promise<void>;
}

export interface SuggestionDeps extends JoinDeps {
  suggestions: SuggestionStore;
}

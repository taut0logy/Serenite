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
  | 'support.not_found'
  | 'support.already_claimed'
  | 'support.not_holder'
  | 'support.closed'
  | 'support.not_claimed'
  | 'support.own_thread'
  | 'support.rate_limited'
  | 'auth.forbidden'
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

// Each call keeps the first value it was given and ignores unknown occurrences.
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
  // Upserts by attendance id; a recorded leave is never undone.
  upsert(entry: AttendanceEntry): Promise<void>;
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
  // True when the user is in another session that overlaps this one and has not ended.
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
  // Takes the user's lock; call before any group lock so the order stays user then group.
  lock(userId: string): Promise<void>;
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
    // Group whose seat is given up in the same transaction, so a full member can swap.
    replacing?: string;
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

export interface JoinTokenDeps extends SuggestionDeps {
  signer: TokenSigner;
  // Runs `fn` under the user's lock, so the overlap check and the log write cannot race.
  issuing<T>(
    userId: string,
    fn: (log: JoinTokenLog & ParticipationSource) => Promise<T>,
  ): Promise<T>;
}

export interface SupportThread {
  id: string;
  memberId: string;
  status: 'open' | 'claimed' | 'closed';
  claimedBy: string | null;
  assessmentId: string;
  openedAt: Date;
  lastEscalatedAt: Date;
  claimedAt: Date | null;
  closedAt: Date | null;
}

export interface SupportMessageRow {
  id: string;
  senderId: string | null;
  text: string;
  createdAt: Date;
}

export interface QueuedThread extends SupportThread {
  messageCount: number;
  lastMessageAt: Date | null;
}

// Writes lock the acting user, then the thread row, and enqueue the events built from the locked row.
export interface SupportStore {
  // Creates the thread, or reopens a closed one for a newer escalation; a purged user gets nothing.
  // An escalation on an open or claimed thread is remembered, without events.
  open(
    req: { id: string; memberId: string; assessmentId: string; at: Date },
    events: (thread: SupportThread) => PendingEvent[],
  ): Promise<void>;
  get(id: string): Promise<SupportThread | null>;
  byMember(memberId: string): Promise<SupportThread | null>;
  // Open threads first, then claimed, oldest first, after the cursor.
  queue(limit: number, after?: QueueCursor): Promise<QueuedThread[]>;
  // The latest 200 oldest first, or those after the given message when it is in the thread.
  messages(threadId: string, after?: string): Promise<SupportMessageRow[]>;
  lastResponderMessageAt(thread: SupportThread): Promise<Date | null>;
  // Only an open thread can be claimed: support.already_claimed otherwise.
  claim(
    id: string,
    responderId: string,
    now: Date,
    events: (thread: SupportThread) => PendingEvent[],
  ): Promise<SupportThread>;
  // Reopens at once when an escalation came in after the claim, emitting `events`; otherwise `closedEvents`.
  close(
    id: string,
    holderId: string,
    now: Date,
    events: (thread: SupportThread) => PendingEvent[],
    closedEvents: (thread: SupportThread) => PendingEvent[],
  ): Promise<SupportThread>;
  // The holder, or an admin for any claimed thread, puts it back in the queue.
  release(
    id: string,
    actorId: string,
    admin: boolean,
    now: Date,
    events: (thread: SupportThread) => PendingEvent[],
  ): Promise<SupportThread>;
  // Puts every thread the user holds back in the queue.
  releaseHeldBy(
    userId: string,
    now: Date,
    events: (thread: SupportThread) => PendingEvent[],
  ): Promise<void>;
  // `decide` sees the locked thread and may refuse; the clock is read under the lock and the stamp rises
  // per thread, so a cursor on (createdAt, id) never skips a message. Throws support.rate_limited past the cap.
  post(
    req: {
      id: string;
      threadId: string;
      senderId: string;
      text: string;
      clock: Clock;
      decide: (thread: SupportThread) => void;
    },
    events: (thread: SupportThread, message: SupportMessageRow) => PendingEvent[],
  ): Promise<SupportMessageRow>;
}

export interface QueueCursor {
  status: 'open' | 'claimed';
  openedAt: Date;
  id: string;
}

export interface SupportDeps {
  support: SupportStore;
  suggestions: SuggestionStore;
  directory: UserDirectory;
  clock: Clock;
  newId: () => string;
}

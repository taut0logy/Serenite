import type { EventDef } from '@serenite/contracts';
import type { Basis } from '../domain/basis.js';
import type { Trigger } from '../domain/triggers.js';

export type Clock = () => Date;

export interface UserProfileRow {
  userId: string;
  assessmentId: string;
  completedAt: Date;
  vector: number[];
  band: string;
  riskEscalated: boolean;
  lastEscalatedAt: Date | null;
  version: number;
}

export interface GroupProfileRow {
  groupId: string;
  status: string;
  seed: number[];
  minBand: string;
  maxBand: string;
  capacity: number;
  facilitatorId: string | null;
  facilitatorMissingSince: Date | null;
  reachedFloor: boolean;
  version: number;
}

export interface MembershipRow {
  groupId: string;
  userId: string;
  active: boolean;
  joinedAt: Date;
  version: number;
  basisAssessmentId: string | null;
  basis: Basis | null;
}

// Bound to one consumer transaction; user and group locks last until it ends.
export interface Projections {
  lockUser(userId: string): Promise<void>;
  lockGroup(groupId: string): Promise<void>;
  isPurged(userId: string): Promise<boolean>;
  user(userId: string): Promise<UserProfileRow | null>;
  saveUser(row: UserProfileRow): Promise<void>;
  fillPendingBases(userId: string, basis: Basis): Promise<void>;
  group(groupId: string): Promise<GroupProfileRow | null>;
  saveGroup(row: GroupProfileRow): Promise<void>;
  membership(groupId: string, userId: string): Promise<MembershipRow | null>;
  saveMembership(row: MembershipRow): Promise<void>;
  activeCount(groupId: string): Promise<number>;
  activeMembers(groupId: string): Promise<string[]>;
  markReachedFloor(groupId: string): Promise<void>;
}

export interface RecommendationCandidate {
  group: GroupProfileRow;
  memberCount: number;
  memberVectors: number[][];
}

export interface RecommendationSource {
  user(userId: string): Promise<UserProfileRow | null>;
  activeGroupIds(userId: string): Promise<string[]>;
  activeGroups(): Promise<RecommendationCandidate[]>;
}

export interface PendingEvent {
  def: EventDef<never>;
  data: never;
}

// Validating at the source keeps a stray field out of a strict event.
export const pending = <T>(def: EventDef<T>, data: T): PendingEvent =>
  ({ def, data: def.data.parse(data) }) as unknown as PendingEvent;

export interface UserDataPurge {
  purge(userId: string, events: PendingEvent[]): Promise<void>;
}

export type Evaluate = (userId: string, triggers: Trigger[]) => Promise<void>;

export interface NewProposal {
  id: string;
  userId: string;
  currentGroupId: string;
  trigger: Trigger;
  createdAt: Date;
}

// Bound to one consumer transaction.
export interface RematchStore {
  memberships(userId: string): Promise<Array<{ groupId: string; basis: Basis }>>;
  hasOpen(userId: string): Promise<boolean>;
  cooldownUntil(userId: string, trigger: Trigger): Promise<Date | null>;
  // Stores the proposal and its events together; false when the user already has one open.
  propose(proposal: NewProposal, events: PendingEvent[]): Promise<boolean>;
  findOpen(id: string): Promise<{ userId: string; trigger: Trigger } | null>;
  close(id: string, status: 'accepted' | 'dismissed' | 'withdrawn', now: Date): Promise<void>;
  startCooldown(userId: string, trigger: Trigger, until: Date): Promise<void>;
  usersWithMemberships(): Promise<string[]>;
}

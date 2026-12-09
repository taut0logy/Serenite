import type { EventDef, EventEnvelope } from '@serenite/contracts';
import type { MemberFacts } from '../domain/export-shape.js';

export type Event<D> = D extends EventDef<infer T> ? EventEnvelope<T> : never;

export interface Pseudonymize {
  user(userId: string): string;
  ref(kind: 'assessment' | 'proposal', id: string): string;
}

export interface PendingEvent {
  def: EventDef<never>;
  subject: string;
  aggregateVersion: number;
  data: never;
}

export const pending = <T>(
  def: EventDef<T>,
  args: { subject: string; aggregateVersion: number; data: T },
): PendingEvent => ({ ...args, def, data: def.data.parse(args.data) }) as unknown as PendingEvent;

export interface FactStore {
  isPurged(pid: string): Promise<boolean>;
  member(f: { pid: string; signupDay: string }): Promise<void>;
  consent(f: { pid: string; consented: boolean; version: number }): Promise<void>;
  assessment(f: {
    key: string;
    pid: string;
    completedDay: string;
    band: string;
    dueDay: string;
  }): Promise<void>;
  group(f: {
    groupId: string;
    status: string;
    capacity: number;
    version: number;
    day: string;
  }): Promise<void>;
  membershipJoined(f: {
    pid: string;
    groupId: string;
    joinedDay: string;
    placement: string;
    policyVersion: string;
    version: number;
  }): Promise<void>;
  membershipLeft(f: {
    pid: string;
    groupId: string;
    leftDay: string;
    reason: string;
    version: number;
  }): Promise<boolean>;
  occurrence(f: {
    occurrenceId: string;
    groupId: string;
    startsAt: string;
    status: 'scheduled' | 'cancelled';
    version: number;
  }): Promise<void>;
  meeting(f: {
    occurrenceId: string;
    groupId: string;
    at: string;
    phase: 'started' | 'ended';
  }): Promise<void>;
  attendance(f: {
    pid: string;
    occurrenceId: string;
    groupId: string;
    role: string;
    day: string;
  }): Promise<void>;
  diaryDay(f: { pid: string; day: string }): Promise<void>;
  companionRisk(f: { key: string; pid: string; level: number; day: string }): Promise<void>;
  rematch(f: { key: string; pid: string; outcome: string; day: string }): Promise<void>;
  purge(pid: string, events: PendingEvent[]): Promise<void>;
}

export interface Deps {
  store: FactStore;
  pseudo: Pseudonymize;
}

export const ROLLUP_FAMILIES = [
  'activity',
  'adherence',
  'groups',
  'attendance',
  'retention',
] as const;
export type RollupFamily = (typeof ROLLUP_FAMILIES)[number];

export interface RollupStore {
  recompute(family: RollupFamily, from: string, to: string): Promise<void>;
  pruneOutbox(): Promise<void>;
}

export interface RollupDeps {
  store: RollupStore;
  lookbackDays: number;
  onFamilyFailed(family: RollupFamily | 'outbox', err: unknown): void;
  onSuccess(at: Date): void;
}

export interface ExportReader {
  consenting(from: string, to: string): AsyncIterable<MemberFacts>;
  log(entry: { from: string; to: string; members: number }): Promise<void>;
}

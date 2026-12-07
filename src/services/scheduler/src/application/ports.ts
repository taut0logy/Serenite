import type { EventDef } from '@serenite/contracts';
import type { FireOutcome, Job, JobKind, JobSpec } from '../domain/job-plan.js';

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

export interface Fired {
  status: FireOutcome['status'];
  event: PendingEvent | null;
  rearmAt?: Date;
}

export interface JobStore {
  upsert(spec: JobSpec): Promise<'insert' | 'update' | 'ignore'>;
  // Upserts cancelled tombstones, so an older scheduled event arriving later still loses.
  cancel(jobs: Array<{ key: string; kind: JobKind }>, version: number): Promise<void>;
  claimDue(now: Date, fire: (job: Job) => Fired): Promise<boolean>;
  expire(key: string): Promise<void>;
  deleteUser(userId: string, events: PendingEvent[]): Promise<void>;
  summary(now: Date): Promise<Record<JobKind, { pending: number; overdue: number }>>;
}

export interface Signals {
  fireFailed(kind: JobKind): void;
}

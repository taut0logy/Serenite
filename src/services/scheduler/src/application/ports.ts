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
  cancel(keys: string[], version: number): Promise<number>;
  // Claims one due job, applies the outcome and enqueues its event in one transaction.
  claimDue(now: Date, fire: (job: Job) => Fired): Promise<boolean>;
  deleteUser(userId: string, events: PendingEvent[]): Promise<void>;
  summary(now: Date): Promise<Record<JobKind, { pending: number; overdue: number }>>;
}

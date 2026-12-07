import { OccurrencesTick, ReminderDue, RematchTick, type EventDef } from '@serenite/contracts';
import { fireOutcome, type Job } from '../domain/job-plan.js';
import { pending, type Fired, type JobStore } from './ports.js';

const MAX_PER_PASS = 100;
const TICKS = { tick_occurrences: OccurrencesTick, tick_rematch: RematchTick } as const;

export const fire = (job: Job, now: Date, at: string): Fired => {
  const { status, event, rearmAt } = fireOutcome(job, now, at);
  const base = { status, ...(rearmAt && { rearmAt }) };
  if (event === null) return { ...base, event: null };
  if (typeof event === 'string') {
    const def: EventDef<{ at: string }> = TICKS[event];
    const data = { at: now.toISOString() };
    return {
      ...base,
      event: pending(def, { subject: 'tick', aggregateVersion: Date.now(), data }),
    };
  }
  const subject = event.kind === 'session' ? event.occurrenceId : event.userId;
  return {
    ...base,
    event: pending(ReminderDue, { subject, aggregateVersion: job.version, data: event }),
  };
};

export async function runDue(deps: { store: JobStore; at: string }, now: Date): Promise<number> {
  let fired = 0;
  while (
    fired < MAX_PER_PASS &&
    (await deps.store.claimDue(now, (job) => fire(job, now, deps.at)))
  ) {
    fired++;
  }
  return fired;
}

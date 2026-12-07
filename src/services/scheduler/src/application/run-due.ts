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

export async function runDue(
  deps: { store: JobStore; at: string; log: { error(obj: object, msg: string): void } },
  now: Date,
): Promise<number> {
  let fired = 0;
  let key = '';
  while (fired < MAX_PER_PASS) {
    try {
      const claimed = await deps.store.claimDue(now, (job) => {
        key = job.key;
        return fire(job, now, deps.at);
      });
      if (!claimed) break;
    } catch (err) {
      if (!key) throw err;
      deps.log.error({ err, key }, 'job failed to fire, expired');
      await deps.store.expire(key);
    }
    fired++;
  }
  return fired;
}

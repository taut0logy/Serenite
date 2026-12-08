import { meter, zeroedCounter } from '@serenite/service-kit';
import { JOB_KINDS, type JobKind } from '../domain/job-plan.js';
import type { JobStore, Signals } from '../application/ports.js';

const CACHE_MS = 15_000;

export function schedulerSignals(): Signals {
  const failures = zeroedCounter(
    'serenite.scheduler.fire_failures',
    'Jobs that threw while firing',
    JOB_KINDS.map((kind) => ({ kind })),
  );
  return { fireFailed: (kind: JobKind) => failures.add(1, { kind }) };
}

export function observeJobs(store: JobStore, clock: () => Date): void {
  const jobs = meter().createObservableGauge('serenite.scheduler.jobs', {
    description: 'Pending and overdue jobs by kind',
  });
  let cached: { at: number; value: Awaited<ReturnType<JobStore['summary']>> } | undefined;
  jobs.addCallback(async (result) => {
    const now = clock();
    if (!cached || now.getTime() - cached.at >= CACHE_MS) {
      try {
        cached = { at: now.getTime(), value: await store.summary(now) };
      } catch {
        return;
      }
    }
    for (const [kind, s] of Object.entries(cached.value)) {
      result.observe(s.pending, { kind, state: 'pending' });
      result.observe(s.overdue, { kind, state: 'overdue' });
    }
  });
}

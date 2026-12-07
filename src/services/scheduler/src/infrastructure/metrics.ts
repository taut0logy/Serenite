import { meter } from '@serenite/service-kit';
import type { JobKind } from '../domain/job-plan.js';
import type { JobStore, Signals } from '../application/ports.js';

const CACHE_MS = 15_000;

export function schedulerSignals(): Signals {
  const failures = meter().createCounter('serenite.scheduler.fire_failures', {
    description: 'Jobs that threw while firing',
  });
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

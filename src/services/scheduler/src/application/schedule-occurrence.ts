import { sessionJobs } from '../domain/job-plan.js';
import type { JobStore } from './ports.js';

export async function scheduleOccurrence(
  deps: { store: JobStore },
  e: { occurrenceId: string; groupId: string; startsAt: string; version: number },
  now: Date,
): Promise<void> {
  const o = { occurrenceId: e.occurrenceId, groupId: e.groupId, startsAt: new Date(e.startsAt) };
  for (const spec of sessionJobs(o, e.version, now)) await deps.store.upsert(spec);
}

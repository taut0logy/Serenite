import { nextDailyAt } from '../domain/job-plan.js';
import type { JobStore } from './ports.js';

export async function ensureTicks(deps: { store: JobStore; at: string }, now: Date): Promise<void> {
  const dueAt = nextDailyAt(now, deps.at);
  for (const kind of ['tick_occurrences', 'tick_rematch'] as const) {
    await deps.store.upsert({
      key: kind.replace('_', ':'),
      kind,
      dueAt,
      payload: {},
      version: 1,
      status: 'pending',
    });
  }
}

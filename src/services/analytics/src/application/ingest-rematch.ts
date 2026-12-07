import type { RematchResolved } from '@serenite/contracts';
import { utcDay } from '../domain/days.js';
import type { Deps, Event } from './ports.js';

export const ingestRematch = async ({ store, pseudo }: Deps, e: Event<typeof RematchResolved>) => {
  const pid = pseudo.user(e.data.userId);
  if (await store.isPurged(pid)) return;
  await store.rematch({
    key: pseudo.ref('proposal', e.data.proposalId),
    pid,
    outcome: e.data.outcome,
    day: utcDay(e.data.resolvedAt),
  });
};

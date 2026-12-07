import type {
  OccurrenceCancelled,
  OccurrenceRescheduled,
  OccurrenceScheduled,
} from '@serenite/contracts';
import type { Deps, Event } from './ports.js';

export const ingestOccurrence = (
  { store }: Deps,
  e: Event<typeof OccurrenceScheduled | typeof OccurrenceRescheduled | typeof OccurrenceCancelled>,
) =>
  store.occurrence({
    occurrenceId: e.data.occurrenceId,
    groupId: e.data.groupId,
    startsAt: e.data.startsAt,
    status: e.type.startsWith('groups.occurrence.cancelled') ? 'cancelled' : 'scheduled',
    version: e.aggregateVersion,
  });

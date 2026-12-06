import {
  OccurrenceCancelled,
  OccurrenceRescheduled,
  OccurrenceScheduled,
} from '@serenite/contracts';
import { pending, type Occurrence, type PendingEvent } from './ports.js';

const times = (o: Occurrence) => ({
  occurrenceId: o.id,
  groupId: o.groupId,
  startsAt: o.startsAt.toISOString(),
});

export const occurrenceScheduled = (o: Occurrence): PendingEvent =>
  pending(OccurrenceScheduled, { ...times(o), endsAt: o.endsAt.toISOString() });

export const occurrenceRescheduled = (o: Occurrence): PendingEvent =>
  pending(OccurrenceRescheduled, { ...times(o), endsAt: o.endsAt.toISOString() });

export const occurrenceCancelled = (o: Occurrence): PendingEvent =>
  pending(OccurrenceCancelled, times(o));

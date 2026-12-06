import type { Occurrence } from './ports.js';

export interface OccurrenceView {
  id: string;
  startsAt: string;
  endsAt: string;
  status: Occurrence['status'];
}

export const toOccurrenceView = (o: Occurrence): OccurrenceView => ({
  id: o.id,
  startsAt: o.startsAt.toISOString(),
  endsAt: o.endsAt.toISOString(),
  status: o.status,
});

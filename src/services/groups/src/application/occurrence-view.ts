import { sessionState, type SessionState } from '../domain/token-window.js';
import type { Occurrence } from './ports.js';

export interface OccurrenceView {
  id: string;
  startsAt: string;
  endsAt: string;
  status: Occurrence['status'];
  session: SessionState;
}

export const toOccurrenceView = (o: Occurrence, now: Date): OccurrenceView => ({
  id: o.id,
  startsAt: o.startsAt.toISOString(),
  endsAt: o.endsAt.toISOString(),
  status: o.status,
  session: sessionState(o, now),
});

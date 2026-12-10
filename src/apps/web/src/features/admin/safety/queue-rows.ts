import type { QueueHealth } from './safety-api';

export interface QueueRow {
  id: string;
  ageBand: QueueHealth['open'][number]['ageBand'];
  assigned: boolean;
  reason: QueueHealth['open'][number]['reason'];
  levelWord?: QueueHealth['open'][number]['levelWord'] | undefined;
}

// Only these fields ever reach the screen; anything else the API adds is dropped.
export const queueRows = (health: QueueHealth): QueueRow[] =>
  health.open.map(({ id, ageBand, assigned, reason, levelWord }) => ({
    id,
    ageBand,
    assigned,
    reason,
    levelWord,
  }));

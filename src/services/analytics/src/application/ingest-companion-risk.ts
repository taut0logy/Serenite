import type { RiskFlagged } from '@serenite/contracts';
import { utcDay } from '../domain/days.js';
import type { Deps, Event } from './ports.js';

export const ingestCompanionRisk = async (
  { store, pseudo }: Deps,
  e: Event<typeof RiskFlagged>,
) => {
  const pid = pseudo.user(e.data.userId);
  if (await store.isPurged(pid)) return;
  await store.companionRisk({ key: e.id, pid, level: e.data.level, day: utcDay(e.data.at) });
};

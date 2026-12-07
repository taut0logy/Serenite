import { addDays, utcDay } from '../domain/days.js';
import { ROLLUP_FAMILIES, type RollupDeps } from './ports.js';

export async function runRollup(deps: RollupDeps, now: Date): Promise<void> {
  const to = utcDay(now.toISOString());
  const from = addDays(to, -deps.lookbackDays);
  let failed = false;
  for (const family of ROLLUP_FAMILIES) {
    try {
      await deps.store.recompute(family, from, to);
    } catch (err) {
      failed = true;
      deps.onFamilyFailed(family, err);
    }
  }
  try {
    await deps.store.pruneOutbox();
  } catch (err) {
    failed = true;
    deps.onFamilyFailed('outbox', err);
  }
  if (!failed) deps.onSuccess(now);
}

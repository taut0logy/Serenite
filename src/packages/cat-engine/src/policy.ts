import { estimateTheta } from './grm.js';
import { selectNext } from './selection.js';
import type { Item, Response, Rng, StopPolicy } from './types.js';

export function shouldStop(policy: StopPolicy, adaptiveCount: number, se: number): boolean {
  if (adaptiveCount >= policy.maxItems) return true;
  return adaptiveCount >= policy.minItems && se <= policy.targetSe;
}

export function nextItem(
  bank: readonly Item[],
  responses: readonly Response[],
  policy: StopPolicy,
  rng: Rng,
): Item | null {
  const ids = responses.map((r) => r.itemId);
  const done = new Set(ids);
  const forced = bank.find((item) => item.forced && !done.has(item.id));
  if (forced) return forced;
  const adaptiveIds = new Set(bank.filter((item) => !item.forced).map((item) => item.id));
  const adaptiveCount = ids.filter((id) => adaptiveIds.has(id)).length;
  const { theta, se } = estimateTheta(responses);
  return shouldStop(policy, adaptiveCount, se) ? null : selectNext(bank, ids, theta, rng);
}

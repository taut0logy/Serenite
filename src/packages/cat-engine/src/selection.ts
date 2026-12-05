import { itemInformation } from './grm.js';
import type { Item, Rng } from './types.js';

export function selectNext(
  bank: readonly Item[],
  administeredIds: readonly string[],
  theta: number,
  rng: Rng,
  poolSize = 5,
): Item | null {
  const done = new Set(administeredIds);
  let open = bank.filter((item) => !done.has(item.id));
  const last = bank.find((item) => item.id === administeredIds[administeredIds.length - 1]);
  const otherTag = last ? open.filter((item) => item.tag !== last.tag) : [];
  if (otherTag.length > 0) open = otherTag;
  const pool = open
    .map((item) => ({ item, info: itemInformation(theta, item.a, item.b) }))
    .sort((x, y) => y.info - x.info)
    .slice(0, poolSize);
  return pool.length === 0 ? null : pool[Math.floor(rng() * pool.length)]!.item;
}

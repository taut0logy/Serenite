import type { Response } from './types.js';

export function responseQuality(
  responses: readonly Response[],
  { longRun = 10, minMedianMs = 800 }: { longRun?: number; minMedianMs?: number } = {},
): { longestRun: number; medianResponseMs: number | null; flagged: boolean } {
  let longestRun = 0;
  let run = 0;
  responses.forEach((r, i) => {
    run = i > 0 && responses[i - 1]!.value === r.value ? run + 1 : 1;
    longestRun = Math.max(longestRun, run);
  });
  const times = responses
    .flatMap((r) => (r.responseTimeMs === undefined ? [] : [r.responseTimeMs]))
    .sort((x, y) => x - y);
  const mid = times.length >> 1;
  const medianResponseMs =
    times.length === 0
      ? null
      : times.length % 2
        ? times[mid]!
        : (times[mid - 1]! + times[mid]!) / 2;
  const flagged =
    longestRun >= longRun || (medianResponseMs !== null && medianResponseMs < minMedianMs);
  return { longestRun, medianResponseMs, flagged };
}

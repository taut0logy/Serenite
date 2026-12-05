import { matchScore } from '@serenite/matching';
import { DOMAINS, GROUP_SEEDS } from '../index.js';
import { mean, spearman } from './stats.js';

const SHIFT = 4;
const SEEDS = GROUP_SEEDS.map((g) => DOMAINS.map((d) => g.seed[d]));

function cosine(a: readonly number[], b: readonly number[]): number {
  const dot = a.reduce((s, x, i) => s + x * b[i]!, 0);
  const na = Math.hypot(...a);
  const nb = Math.hypot(...b);
  return na === 0 || nb === 0 ? 0 : dot / (na * nb);
}

const shifted = (v: readonly number[]): number[] => v.map((x) => x + SHIFT);

export interface MatchingResult {
  groups: number;
  distanceScores: number[];
  cosineRaw: number[];
  cosineShifted: number[];
  rankAgreement: number;
}

export function runMatching(
  hat: readonly (readonly number[])[],
  truth: readonly (readonly number[])[],
): MatchingResult {
  const out: MatchingResult = {
    groups: SEEDS.length,
    distanceScores: [],
    cosineRaw: [],
    cosineShifted: [],
    rankAgreement: 0,
  };
  const rhos = hat.map((user, u) => {
    const observed = SEEDS.map((g) => matchScore(user, g));
    out.distanceScores.push(...observed);
    for (const g of SEEDS) {
      out.cosineRaw.push(100 * cosine(user, g));
      out.cosineShifted.push(100 * cosine(shifted(user), shifted(g)));
    }
    return spearman(
      observed,
      SEEDS.map((g) => matchScore(truth[u]!, g)),
    );
  });
  out.rankAgreement = mean(rhos.filter(Number.isFinite));
  return out;
}

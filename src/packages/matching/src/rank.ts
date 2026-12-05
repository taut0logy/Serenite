import {
  checkEligibility,
  type GroupFacts,
  type MemberFacts,
  type PlacementPolicy,
} from './eligibility.js';
import { explain, matchScore } from './score.js';
import type { Vector } from './vector.js';

export interface Candidate {
  id: string;
  facts: GroupFacts;
  profile: Vector;
}

export function rankGroups(
  member: MemberFacts,
  user: Vector,
  candidates: readonly Candidate[],
  opts: { policy: PlacementPolicy; dims: readonly string[]; scale?: number },
): Array<{ id: string; score: number; reasons: string[] }> {
  return candidates
    .filter((c) => checkEligibility(member, c.facts, opts.policy) === null)
    .map((c) => ({
      id: c.id,
      score: matchScore(user, c.profile, opts.scale),
      reasons: explain(user, c.profile, opts.dims),
    }))
    .sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

export const alternatives = (
  currentScore: number,
  ranked: readonly { id: string; score: number }[],
  margin: number,
  max = 3,
): { id: string; score: number }[] =>
  ranked.filter((r) => r.score >= currentScore + margin).slice(0, max);

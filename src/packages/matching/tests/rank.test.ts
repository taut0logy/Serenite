import { expect, test } from 'vitest';
import { alternatives, rankGroups } from '../src/index.js';
import type { Candidate, MemberFacts, PlacementPolicy } from '../src/index.js';

const policy: PlacementPolicy = { levels: ['L0', 'L1'], leadRequiredFrom: 'L1', maxGroups: 3 };
const member: MemberFacts = { level: 'L0', blocked: false, groupCount: 0, isMember: false };
const facts = { minLevel: 'L0', maxLevel: 'L0', capacity: 5, memberCount: 0, hasLead: false };
const cand = (id: string, x: number, over = {}): Candidate => ({
  id,
  facts: { ...facts, ...over },
  profile: [x, 0],
});

test('rankGroups drops ineligible, sorts by score then id', () => {
  const ranked = rankGroups(
    member,
    [0, 0],
    [cand('c', 2), cand('b', 0), cand('a', 0), cand('full', 0, { memberCount: 5 })],
    { policy, dims: ['x', 'y'] },
  );
  expect(ranked.map((r) => [r.id, r.score])).toEqual([
    ['a', 100],
    ['b', 100],
    ['c', 37],
  ]);
  expect(ranked[0]!.reasons).toEqual(['x', 'y']);
});

test('alternatives need the full margin and cap at three', () => {
  expect(alternatives(50, [{ id: 'a', score: 59 }], 10)).toEqual([]);
  const ranked = ['a', 'b', 'c', 'd'].map((id) => ({ id, score: 90 }));
  expect(alternatives(50, ranked, 10).map((r) => r.id)).toEqual(['a', 'b', 'c']);
});

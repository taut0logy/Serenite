import { expect, test } from 'vitest';
import { rankGroups, toVector } from '../src/index.js';
import type { Candidate, PlacementPolicy } from '../src/index.js';

const dims = ['reading', 'listening', 'speaking'];
const policy: PlacementPolicy = {
  levels: ['A1', 'A2', 'B1', 'B2'],
  leadRequiredFrom: 'B2',
  maxGroups: 2,
};
const open = { capacity: 8, memberCount: 2, hasLead: true };

const groups: Candidate[] = [
  {
    id: 'reading-circle',
    facts: { ...open, minLevel: 'A1', maxLevel: 'B1' },
    profile: toVector({ reading: 1.5 }, dims),
  },
  {
    id: 'conversation-club',
    facts: { ...open, minLevel: 'A2', maxLevel: 'B2' },
    profile: toVector({ listening: 1, speaking: 1.5 }, dims),
  },
  {
    id: 'exam-prep',
    facts: { ...open, minLevel: 'B2', maxLevel: 'B2' },
    profile: toVector({ reading: 1, speaking: 1 }, dims),
  },
];

test('example: tutoring groups by reading/listening/speaking and CEFR levels', () => {
  const learner = { level: 'A2', blocked: false, groupCount: 0, isMember: false };
  const ranked = rankGroups(learner, toVector({ listening: 0.8, speaking: 1.2 }, dims), groups, {
    policy,
    dims,
  });
  expect(ranked.map((r) => r.id)).toEqual(['conversation-club', 'reading-circle']);
  expect(ranked[0]!.reasons).toEqual(['speaking', 'listening']);
});

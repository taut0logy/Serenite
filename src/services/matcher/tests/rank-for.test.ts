import { expect, test } from 'vitest';
import type { RecommendationCandidate, UserProfileRow } from '../src/application/ports.js';
import { rankFor } from '../src/application/rank-for.js';

const user: UserProfileRow = {
  userId: 'u',
  assessmentId: 'a',
  completedAt: new Date(0),
  vector: [0, 0, 0, 0, 0, 0],
  band: 'MILD',
  riskEscalated: false,
  lastEscalatedAt: null,
  version: 1,
};
const candidate = (groupId: string): RecommendationCandidate => ({
  group: {
    groupId,
    status: 'active',
    seed: [0, 0, 0, 0, 0, 0],
    minBand: 'MINIMAL',
    maxBand: 'MODERATE',
    capacity: 12,
    facilitatorId: 'f',
    facilitatorMissingSince: null,
    reachedFloor: true,
    version: 1,
  },
  memberCount: 4,
  memberVectors: [],
});

test('a member at the group limit is still ranked alternatives, which replace one seat', () => {
  const mine = new Set(['g1', 'g2', 'g3']);
  const ranked = rankFor(user, mine, [...mine, 'g4'].map(candidate));
  expect(ranked.map((r) => r.id)).toEqual(['g4']);
});

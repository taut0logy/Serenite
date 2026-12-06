import { expect, test } from 'vitest';
import { facilitatorMissing, smallGroup, triggerFor } from '../src/domain/triggers.js';

const basis = { basisBand: 'MILD', basisVector: [0, 0], band: 'MILD' };

test('triggerFor: band change triggers; shift 0.75 does not, 0.76 does', () => {
  expect(triggerFor({ ...basis, vector: [0, 0] }, 0.75)).toBeNull();
  expect(triggerFor({ ...basis, vector: [0.75, 0] }, 0.75)).toBeNull();
  expect(triggerFor({ ...basis, vector: [0.76, 0] }, 0.75)).toBe('assessment');
  expect(triggerFor({ ...basis, band: 'MODERATE', vector: [0, 0] }, 0.75)).toBe('assessment');
});

test('smallGroup only after reaching the floor; facilitatorMissing after 14 days only for lead-required groups', () => {
  expect(smallGroup({ reachedFloor: true, memberCount: 2 }, 3)).toBe(true);
  expect(smallGroup({ reachedFloor: false, memberCount: 2 }, 3)).toBe(false);
  expect(smallGroup({ reachedFloor: true, memberCount: 3 }, 3)).toBe(false);
  expect(smallGroup({ reachedFloor: true, memberCount: 0 }, 3)).toBe(false);

  const now = new Date('2026-12-20T00:00:00Z');
  const since = (days: number) => new Date(now.getTime() - days * 86_400_000);
  const missing = (requiresLead: boolean, days: number | null) =>
    facilitatorMissing(
      { requiresLead, facilitatorMissingSince: days === null ? null : since(days) },
      now,
      14,
    );
  expect(missing(true, 15)).toBe(true);
  expect(missing(true, 14)).toBe(false);
  expect(missing(false, 15)).toBe(false);
  expect(missing(true, null)).toBe(false);
});

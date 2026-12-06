import { expect, test } from 'vitest';
import { decideRematch } from '../src/domain/rematch.js';

const now = new Date('2026-12-20T00:00:00Z');
const base = {
  trigger: 'assessment' as const,
  held: false,
  openProposal: false,
  cooldownUntil: null,
  now,
  currentScore: 40,
  ranked: [
    { id: 'a', score: 80 },
    { id: 'b', score: 70 },
    { id: 'c', score: 60 },
    { id: 'd', score: 50 },
    { id: 'e', score: 45 },
  ],
  margin: 10,
};

test('decideRematch: held, open proposal, active cooldown, margin 9.9 give null; margin 10 gives up to three', () => {
  expect(decideRematch({ ...base, held: true })).toBeNull();
  expect(decideRematch({ ...base, openProposal: true })).toBeNull();
  expect(decideRematch({ ...base, cooldownUntil: new Date(now.getTime() + 1) })).toBeNull();
  expect(decideRematch({ ...base, cooldownUntil: now })?.alternatives).toHaveLength(3);
  expect(decideRematch({ ...base, ranked: [{ id: 'a', score: 49.9 }] })).toBeNull();
  expect(decideRematch({ ...base, ranked: [{ id: 'a', score: 50 }] })?.alternatives).toEqual([
    { id: 'a', score: 50 },
  ]);
  expect(decideRematch(base)?.alternatives.map((a) => a.id)).toEqual(['a', 'b', 'c']);
});

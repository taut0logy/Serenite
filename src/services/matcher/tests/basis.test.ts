import { expect, test } from 'vitest';
import { basisOnJoin } from '../src/domain/basis.js';

const at = new Date('2026-12-05T10:00:00Z');
const latest = (completedAt: Date) => ({
  assessmentId: 'a2',
  completedAt,
  vector: [1, 2, 3, 4, 5, 6],
  band: 'MILD',
});

test('basisOnJoin: newer-or-equal projection copied, older or missing is pending', () => {
  const copied = { assessmentId: 'a2', vector: [1, 2, 3, 4, 5, 6], band: 'MILD' };
  expect(basisOnJoin(latest(at), { assessmentCompletedAt: at })).toEqual(copied);
  expect(basisOnJoin(latest(new Date(at.getTime() + 1)), { assessmentCompletedAt: at })).toEqual(
    copied,
  );
  expect(basisOnJoin(latest(new Date(at.getTime() - 1)), { assessmentCompletedAt: at })).toBe(
    'pending',
  );
  expect(basisOnJoin(null, { assessmentCompletedAt: at })).toBe('pending');
});

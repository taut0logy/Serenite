import { expect, test } from 'vitest';
import { barFraction, dueState } from '../src/features/assessment/results-model';

test('barFraction is a clamped linear map', () => {
  expect(barFraction(-9)).toBe(0);
  expect(barFraction(0)).toBe(0.5);
  expect(barFraction(1.5)).toBe(0.75);
  expect(barFraction(9)).toBe(1);
});

test('dueState separates none, due, soon and later', () => {
  const now = Date.parse('2026-12-05T00:00:00Z');
  const re = (dueAt: string | null, due = false, hasAssessment = true) => ({
    hasAssessment,
    dueAt,
    due,
  });
  expect(dueState(re(null, false, false), now)).toBe('none');
  expect(dueState(re('2026-12-01T00:00:00Z', true), now)).toBe('due');
  expect(dueState(re('2026-12-10T00:00:00Z'), now)).toBe('soon');
  expect(dueState(re('2027-01-10T00:00:00Z'), now)).toBe('later');
});

import { expect, test } from 'vitest';
import { domainLevel, dueState } from '../src/features/assessment/results-model';

test('domainLevel clamps the bar and labels by range', () => {
  expect(domainLevel(-9)).toEqual({ fraction: 0, level: 'low' });
  expect(domainLevel(0)).toEqual({ fraction: 0.5, level: 'typical' });
  expect(domainLevel(1)).toMatchObject({ level: 'elevated' });
  expect(domainLevel(9)).toEqual({ fraction: 1, level: 'high' });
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

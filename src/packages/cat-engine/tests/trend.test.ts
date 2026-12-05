import { expect, test } from 'vitest';
import { changeVerdict } from '../src/trend.js';

test('changeVerdict thresholds at 0.3 and null handling', () => {
  expect(changeVerdict(1, 0.6)).toBe('improved');
  expect(changeVerdict(1, 1.4)).toBe('worsened');
  expect(changeVerdict(1, 0.75)).toBe('stable');
  expect(changeVerdict(1, 1.25)).toBe('stable');
  expect(changeVerdict(0, 0.3)).toBe('worsened');
  expect(changeVerdict(0, -0.3)).toBe('improved');
  expect(changeVerdict(null, 1)).toBe('stable');
  expect(changeVerdict(1, null)).toBe('stable');
});

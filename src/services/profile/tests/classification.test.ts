import { expect, test } from 'vitest';
import { parseClassification } from '../src/domain/classification.js';

test.each([
  ['2', 4, 2],
  ['UNCLEAR', 4, null],
  ['7', 4, null],
  ['-1', 4, null],
  ['', 4, null],
  ['answer: 1', 4, 1],
])('parseClassification %s', (raw, count, expected) => {
  expect(parseClassification(raw, count)).toBe(expected);
});

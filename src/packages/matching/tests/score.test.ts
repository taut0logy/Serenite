import { expect, test } from 'vitest';
import { blend, centroid, explain, matchScore, toVector } from '../src/index.js';

test('score is 100 at zero distance and decays as 100*exp(-d/2)', () => {
  expect(matchScore([0, 0], [0, 0])).toBe(100);
  expect(matchScore([0, 0], [2, 0])).toBe(37);
  expect(matchScore([0], [100])).toBe(0);
});

test('toVector fills missing keys with 0; centroid averages, empty is null', () => {
  expect(toVector({ b: 2 }, ['a', 'b'])).toEqual([0, 2]);
  expect(
    centroid([
      [1, 3],
      [3, 5],
    ]),
  ).toEqual([2, 4]);
  expect(centroid([])).toBeNull();
});

test('blend weight is min(1, m/5); null centroid returns seed', () => {
  expect(blend([10, 0], null, 3)).toEqual([10, 0]);
  expect(blend([10, 0], [0, 10], 1)).toEqual([8, 2]);
  expect(blend([10, 0], [0, 10], 9)).toEqual([0, 10]);
});

test('explain prefers shared elevation and falls back to closeness', () => {
  expect(explain([1, 3, 2], [2, 3, -1], ['a', 'b', 'c'])).toEqual(['b', 'a']);
  expect(explain([-1, -1, -3], [-1, -2, -1], ['a', 'b', 'c'])).toEqual(['a', 'b']);
  expect(explain([1, 1], [1, 1], ['a', 'b'], 1)).toEqual(['a']);
});

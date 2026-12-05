import { expect, test } from 'vitest';
import { categoryProbabilities, estimateTheta } from '../src/grm.js';
import type { Response } from '../src/types.js';

const b = [-1, 0, 1];
const answers = (value: number, n: number): Response[] =>
  Array.from({ length: n }, (_, i) => ({ itemId: `i${i}`, a: 2, b, value }));

test('category probabilities sum to 1 and shift up with theta', () => {
  const low = categoryProbabilities(-1, 2, b);
  const high = categoryProbabilities(1, 2, b);
  expect(low).toHaveLength(4);
  expect(low.reduce((s, p) => s + p, 0)).toBeCloseTo(1, 12);
  expect(high.at(-1)!).toBeGreaterThan(low.at(-1)!);
});

test('all-minimum and all-maximum patterns give finite, ordered estimates', () => {
  const min = estimateTheta(answers(0, 20));
  const max = estimateTheta(answers(3, 20));
  expect(min.theta).toBeLessThan(0);
  expect(max.theta).toBeGreaterThan(0);
  expect(Number.isFinite(min.se) && Number.isFinite(max.se)).toBe(true);
});

test('more items shrink the standard error', () => {
  const mixed = (n: number) => answers(0, n).map((r, i) => ({ ...r, value: i % 4 }));
  expect(estimateTheta(mixed(12)).se).toBeLessThan(estimateTheta(mixed(4)).se);
});

test('no responses give the prior and an impossible answer gives the fallback', () => {
  expect(estimateTheta([]).theta).toBeCloseTo(0, 12);
  expect(estimateTheta(answers(9, 1))).toEqual({ theta: 0, se: 1 });
});

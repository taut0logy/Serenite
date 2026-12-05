import { expect, test } from 'vitest';
import { categoryProbabilities, estimateTheta, itemInformation } from '../src/grm.js';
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

// Reference values computed by running the old client grm.ts once in a scratch script.
test('information and estimates match the reference engine', () => {
  expect(itemInformation(0, 2, [0])).toBe(1);
  expect(itemInformation(0.5, 1.5, [-1, 0.2, 1.3])).toBeCloseTo(0.680103557718007, 12);
  expect(itemInformation(0.5, 1.5, [-0.5, 0.5])).toBeCloseTo(0.6276754014380491, 12);
  const top = estimateTheta(answers(3, 3));
  expect(top.theta).toBeCloseTo(1.629192271234898, 10);
  expect(top.se).toBeCloseTo(0.5951018612940254, 10);
  const ladder = estimateTheta(
    [0, 1, 2, 3].map((value, i) => ({ itemId: `l${i}`, a: 2, b, value })),
  );
  expect(ladder.theta).toBeCloseTo(0, 10);
  expect(ladder.se).toBeCloseTo(0.47028845666658997, 10);
  const mixed = estimateTheta([
    { itemId: 'y', a: 1.2, b: [-0.5, 0.8], value: 2 },
    { itemId: 'z', a: 2, b, value: 1 },
  ]);
  expect(mixed.theta).toBeCloseTo(0.07767538402552336, 10);
  expect(mixed.se).toBeCloseTo(0.6386753007537233, 10);
});

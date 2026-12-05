import { expect, test } from 'vitest';
import { responseQuality } from '../src/quality.js';
import type { Response } from '../src/types.js';

const run = (values: number[], ms?: number): Response[] =>
  values.map((value, i) => ({
    itemId: `i${i}`,
    a: 1,
    b: [0],
    value,
    ...(ms === undefined ? {} : { responseTimeMs: ms }),
  }));

test('quality flags a 10-run and fast median but not a 9-run', () => {
  expect(
    responseQuality(
      run(
        Array.from({ length: 10 }, () => 2),
        2000,
      ),
    ).flagged,
  ).toBe(true);
  expect(responseQuality(run([...Array.from({ length: 9 }, () => 2), 1], 2000))).toEqual({
    longestRun: 9,
    medianResponseMs: 2000,
    flagged: false,
  });
  expect(responseQuality(run([0, 1, 0, 1], 500)).flagged).toBe(true);
});

test('quality without timings has no median and is not flagged by it', () => {
  expect(responseQuality(run([0, 1, 0]))).toEqual({
    longestRun: 1,
    medianResponseMs: null,
    flagged: false,
  });
});

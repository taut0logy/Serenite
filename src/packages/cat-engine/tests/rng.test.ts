import { expect, test } from 'vitest';
import { mulberry32 } from '../src/rng.js';

test('mulberry32 is deterministic and pinned', () => {
  const next = mulberry32(20260830);
  expect([1, 2, 3, 4, 5].map(() => next())).toEqual([
    0.6604016500059515, 0.2345160508994013, 0.6485631060786545, 0.395392449805513,
    0.8102874106261879,
  ]);
  expect(mulberry32(1)()).toBe(mulberry32(1)());
});

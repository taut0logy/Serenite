import { expect, test } from 'vitest';
import { createFrameLimiter, overCap } from '../src/domain/socket-limits.js';

test('frame limiter allows 10 frames per 10 s and refills', () => {
  const l = createFrameLimiter(10, 10_000);
  for (let i = 0; i < 10; i++) expect(l.allow(1000 + i)).toBe(true);
  expect(l.allow(5000)).toBe(false);
  expect(l.allow(11_100)).toBe(true);
});

test('overCap is true at the cap', () => {
  expect(overCap(4, 5)).toBe(false);
  expect(overCap(5, 5)).toBe(true);
});

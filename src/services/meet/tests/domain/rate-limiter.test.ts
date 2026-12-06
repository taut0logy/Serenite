import { expect, test } from 'vitest';
import { MEET_BUCKETS, createLimiter } from '../../src/domain/rate-limiter.js';

test('limiter refills continuously; 6th chat in 10 s refused, allowed again after 2 s', () => {
  const l = createLimiter(MEET_BUCKETS);
  for (let i = 0; i < 5; i++) expect(l.allow('chat', i * 100)).toBe(true);
  expect(l.allow('chat', 500)).toBe(false);
  expect(l.allow('chat', 1900)).toBe(false);
  expect(l.allow('chat', 2400)).toBe(true);
  expect(l.allow('chat', 2500)).toBe(false);
});

test('buckets are independent and never exceed capacity', () => {
  const l = createLimiter(MEET_BUCKETS);
  for (let i = 0; i < 5; i++) l.allow('chat', 0);
  expect(l.allow('reaction', 0)).toBe(true);
  for (let i = 0; i < 5; i++) expect(l.allow('chat', 1_000_000)).toBe(true);
  expect(l.allow('chat', 1_000_000)).toBe(false);
});

test('R21 values', () => {
  expect(Object.keys(MEET_BUCKETS).sort()).toEqual([
    'chat',
    'frame',
    'hand',
    'moderate',
    'poll',
    'produce',
    'reaction',
    'viewport',
  ]);
  expect(MEET_BUCKETS.chat).toEqual({ capacity: 5, refillMs: 2000 });
});

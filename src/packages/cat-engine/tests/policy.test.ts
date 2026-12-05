import { expect, test } from 'vitest';
import { nextItem, shouldStop } from '../src/policy.js';
import type { Item, Response, StopPolicy } from '../src/types.js';

const policy: StopPolicy = { targetSe: 0.01, minItems: 2, maxItems: 4 };
const bank: Item[] = [
  { id: 'f', a: 1, b: [0], forced: true },
  ...Array.from({ length: 8 }, (_, i) => ({ id: `q${i}`, a: 1.5, b: [-1, 0, 1] })),
];
const answer = (id: string, value = 1): Response => ({ itemId: id, a: 1.5, b: [-1, 0, 1], value });

test('shouldStop honours max, min and target', () => {
  expect(shouldStop(policy, 4, 5)).toBe(true);
  expect(shouldStop(policy, 1, 0)).toBe(false);
  expect(shouldStop(policy, 2, 0.5)).toBe(false);
  expect(shouldStop(policy, 2, 0.01)).toBe(true);
});

test('nextItem serves forced items first, then stops by rule', () => {
  expect(nextItem(bank, [], policy, () => 0)!.id).toBe('f');
  const done = [answer('f'), answer('q0'), answer('q1'), answer('q2')];
  expect(nextItem(bank, done.slice(0, 3), policy, () => 0)).not.toBeNull();
  expect(nextItem(bank, [...done, answer('q3')], policy, () => 0)).toBeNull();
});

test('nextItem stops on standard error before maxItems', () => {
  const loose: StopPolicy = { targetSe: 0.9, minItems: 1, maxItems: 8 };
  const done = [answer('f'), answer('q0')];
  expect(nextItem(bank, done.slice(0, 1), loose, () => 0)).not.toBeNull();
  expect(nextItem(bank, done, loose, () => 0)).toBeNull();
});

test('nextItem counts only non-forced bank items toward the limits', () => {
  const tight: StopPolicy = { targetSe: 0.0001, minItems: 1, maxItems: 2 };
  const stray = [answer('f'), answer('gone'), answer('q0')];
  expect(nextItem(bank, stray, tight, () => 0)).not.toBeNull();
});

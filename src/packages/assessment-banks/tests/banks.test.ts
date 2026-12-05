import { createHash } from 'node:crypto';
import { expect, test } from 'vitest';
import { BANKS, DOMAINS, SCALES } from '../src/index.js';

const fingerprint = (): string =>
  createHash('sha256')
    .update(JSON.stringify(DOMAINS.flatMap((d) => BANKS[d].map((i) => [i.id, i.a, i.b]))))
    .digest('hex');

test('bank parameters match the audited fingerprint', () => {
  expect(fingerprint()).toBe('4ef792d40322eb6ff890b0cc0c7cebec29366fe388810a78b3ef1ba6288a3175');
});

test('bank shape: 105 items, 84 adaptive, unique ids, increasing thresholds, scale category counts match', () => {
  const all = DOMAINS.flatMap((d) => BANKS[d]);
  expect(all).toHaveLength(105);
  expect(all.filter((i) => !i.forced)).toHaveLength(84);
  expect(all.filter((i) => i.safety).map((i) => i.id)).toEqual(['phq9']);
  expect(new Set(all.map((i) => i.id)).size).toBe(105);
  for (const i of all) {
    expect(i.b.every((v, k) => k === 0 || v > i.b[k - 1]!)).toBe(true);
    expect(i.b.length + 1).toBe(SCALES[i.scaleId]!.options.length);
  }
});

import { createHash } from 'node:crypto';
import { expect, test } from 'vitest';
import { BANKS, DOMAINS, SCALES } from '../src/index.js';

const fingerprint = (): string =>
  createHash('sha256')
    .update(
      JSON.stringify(
        DOMAINS.flatMap((d) =>
          BANKS[d].map((i) => [
            i.id,
            i.text,
            i.tag,
            i.forced,
            i.provenance,
            i.scaleId,
            i.safety,
            i.a,
            i.b,
          ]),
        ),
      ),
    )
    .digest('hex');

test('bank parameters match the audited fingerprint', () => {
  expect(fingerprint()).toBe('de95432f105a8f4a9b8be7c25725b1d539f9dc452bcd1c25d1ebdee1df597e70');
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

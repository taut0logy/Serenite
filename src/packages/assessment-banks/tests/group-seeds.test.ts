import { createHash } from 'node:crypto';
import { expect, test } from 'vitest';
import { BANDS, DOMAINS, GROUP_POLICY, GROUP_SEEDS } from '../src/index.js';

test('group seeds match the audited fingerprint; 19 groups; capacities 3..12; bands ordered', () => {
  const vectors = JSON.stringify(GROUP_SEEDS.map((g) => DOMAINS.map((d) => g.seed[d])));
  expect(createHash('sha256').update(vectors).digest('hex')).toBe(
    '5aa378ab5ae71aac9225eb70c40205bdc6af610606f11d49aadf0c430076a7a9',
  );
  expect(GROUP_SEEDS).toHaveLength(19);
  for (const g of GROUP_SEEDS) {
    expect(g.capacity).toBeGreaterThanOrEqual(3);
    expect(g.capacity).toBeLessThanOrEqual(12);
    expect(BANDS.indexOf(g.minBand)).toBeLessThanOrEqual(BANDS.indexOf(g.maxBand));
    expect(g.weekday).toBeGreaterThanOrEqual(0);
    expect(g.weekday).toBeLessThanOrEqual(6);
  }
  expect(GROUP_POLICY.levels).toBe(BANDS);
});

import { expect, test } from 'vitest';
import { categoryProbabilities, estimateTheta, mulberry32, nextItem } from '../src/index.js';
import type { Item, Response, StopPolicy } from '../src/index.js';

const policy: StopPolicy = { targetSe: 0.3, minItems: 5, maxItems: 15 };
const bankFor = (domain: string): Item[] =>
  Array.from({ length: 40 }, (_, i) => ({
    id: `${domain}-${i}`,
    a: 1 + (i % 5) * 0.4,
    b: [-2 + (i % 8) * 0.3, -0.8 + (i % 7) * 0.3, 0.4 + (i % 6) * 0.3, 1.4 + (i % 4) * 0.3],
    tag: `topic-${i % 4}`,
  }));
const banks: Record<string, Item[]> = { reading: bankFor('reading'), maths: bankFor('maths') };

function sit(bank: Item[], trueTheta: number, rng: () => number): { theta: number; items: number } {
  const responses: Response[] = [];
  for (;;) {
    const item = nextItem(bank, responses, policy, rng);
    if (!item) break;
    const u = rng();
    let acc = 0;
    const probs = categoryProbabilities(trueTheta, item.a, item.b);
    const value = probs.findIndex((p) => (acc += p) >= u);
    responses.push({
      itemId: item.id,
      a: item.a,
      b: item.b,
      value: value < 0 ? probs.length - 1 : value,
    });
  }
  return { theta: estimateTheta(responses).theta, items: responses.length };
}

test('example: two-domain placement test recovers ability', () => {
  const rng = mulberry32(7);
  const normal = () => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
  let squared = 0;
  let n = 0;
  for (let student = 0; student < 100; student++) {
    for (const domain of Object.keys(banks)) {
      const truth = normal();
      const { theta, items } = sit(banks[domain]!, truth, rng);
      expect(items).toBeLessThanOrEqual(policy.maxItems);
      squared += (theta - truth) ** 2;
      n++;
    }
  }
  expect(Math.sqrt(squared / n)).toBeLessThan(0.6);
});

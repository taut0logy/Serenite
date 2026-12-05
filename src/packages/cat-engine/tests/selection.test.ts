import { expect, test } from 'vitest';
import { itemInformation } from '../src/grm.js';
import { selectNext } from '../src/selection.js';
import type { Item } from '../src/types.js';

const bank: Item[] = [0.6, 1.2, 0.9, 2.4, 1.8, 1.5, 0.7].map((a, i) => ({
  id: `q${i}`,
  a,
  b: [-1, 0, 1],
  tag: i === 3 || i === 4 ? 'x' : 'y',
}));
const ranked = [...bank].sort(
  (p, q) => itemInformation(0, q.a, q.b) - itemInformation(0, p.a, p.b),
);

test('selectNext honours exposure pool and tag rule', () => {
  expect(selectNext(bank, [], 0, () => 0)!.id).toBe(ranked[0]!.id);
  expect(selectNext(bank, [], 0, () => 0.999)!.id).toBe(ranked[4]!.id);
  expect(selectNext(bank, ['q3'], 0, () => 0)!.tag).toBe('y');
});

test('selectNext falls back to the same tag and returns null when exhausted', () => {
  const sameTag = bank.filter((i) => i.tag === 'x');
  expect(selectNext(sameTag, ['q3'], 0, () => 0)!.id).toBe('q4');
  expect(
    selectNext(
      bank,
      bank.map((i) => i.id),
      0,
      () => 0,
    ),
  ).toBeNull();
});

test('ranking mixes discrimination, category counts and spreads', () => {
  const mixed: Item[] = [
    { id: 'wide', a: 1.5, b: [-2, 0, 2] },
    { id: 'tight', a: 1.5, b: [-0.3, 0, 0.3] },
    { id: 'binary', a: 2, b: [0] },
    { id: 'flat', a: 0.5, b: [0, 1] },
  ];
  const order = [...mixed].sort(
    (p, q) => itemInformation(0, q.a, q.b) - itemInformation(0, p.a, p.b),
  );
  expect(order.map((i) => i.id)).toEqual(['binary', 'tight', 'wide', 'flat']);
  expect(selectNext(mixed, [], 0, () => 0)!.id).toBe('binary');
  expect(selectNext(mixed, [], 0, () => 0.999, 2)!.id).toBe('tight');
});

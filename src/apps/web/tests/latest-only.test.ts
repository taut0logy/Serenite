import { expect, test } from 'vitest';
import { latestOnly } from '../src/features/support/latest-only';

test('a response older than one already applied is ignored', () => {
  const order = latestOnly();
  const first = order.start();
  const second = order.start();
  expect(order.accept(second)).toBe(true);
  expect(order.accept(first)).toBe(false);
  expect(order.accept(order.start())).toBe(true);
});

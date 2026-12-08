import { metrics, type Meter } from '@opentelemetry/api';
import { expect, test, vi } from 'vitest';
import { zeroedCounter } from '../src/metrics.js';

test('zeroedCounter records a zero sample for every series up front', () => {
  const add = vi.fn();
  const fake = { createCounter: () => ({ add }) } as unknown as Meter;
  vi.spyOn(metrics, 'getMeter').mockReturnValue(fake);
  zeroedCounter('x', 'd', [{ kind: 'a' }, { kind: 'b' }]);
  expect(add.mock.calls).toEqual([
    [0, { kind: 'a' }],
    [0, { kind: 'b' }],
  ]);
});

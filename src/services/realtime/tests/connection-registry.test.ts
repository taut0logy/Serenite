import { expect, test } from 'vitest';
import { createConnectionRegistry } from '../src/application/connection-registry.js';
import type { RtChannel } from '../src/application/ports.js';

const chan = (): RtChannel => ({ send: () => undefined, close: () => undefined });

test('registry: the sixth socket of a user returns the oldest to replace; bySession finds rebinds', () => {
  const r = createConnectionRegistry();
  const first = chan();
  expect(r.add('u1', 's1', first)).toBeNull();
  for (let i = 0; i < 4; i++) expect(r.add('u1', 's1', chan())).toBeNull();
  const other = chan();
  r.add('u2', 's9', other);
  expect(r.add('u1', 's1', chan())).toBe(first);
  expect(r.byUser('u1')).toHaveLength(5);
  expect(r.byUser('u2')).toEqual([other]);
  r.rebind(other, 's10');
  expect(r.bySession('s9')).toEqual([]);
  expect(r.bySession('s10')).toEqual([other]);
  r.remove(other);
  expect(r.size()).toBe(5);
});

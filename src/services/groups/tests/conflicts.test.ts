import { expect, test } from 'vitest';
import { conflicts } from '../src/domain/conflicts.js';

const w = (groupId: string, from: number, to: number) => ({
  groupId,
  startsAt: new Date(from),
  endsAt: new Date(to),
});

test('conflicts finds overlapping windows across groups only, touching ends do not overlap', () => {
  const found = conflicts([w('a', 0, 10), w('b', 5, 15), w('c', 15, 20), w('a', 7, 12)]);
  expect(found.get('a')).toEqual(['b']);
  expect(found.get('b')).toEqual(['a']);
  expect(found.has('c')).toBe(false);
});

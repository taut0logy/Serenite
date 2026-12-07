import { expect, test } from 'vitest';
import { sessionRecipients, staffRecipients } from '../src/domain/recipients.js';

test('sessionRecipients drops paused members, keeps the facilitator, removes duplicates', () => {
  const members = [
    { userId: 'a', role: 'member' as const },
    { userId: 'b', role: 'member' as const },
    { userId: 'f', role: 'facilitator' as const },
    { userId: 'a', role: 'member' as const },
  ];
  expect(sessionRecipients(members, new Set(['b', 'f']))).toEqual(['a', 'f']);
});

test('staffRecipients falls back to admins only when there is no responder', () => {
  expect(staffRecipients(['r1', 'r1', 'r2'], ['ad'])).toEqual(['r1', 'r2']);
  expect(staffRecipients([], ['ad', 'ad'])).toEqual(['ad']);
  expect(staffRecipients([], [])).toEqual([]);
});

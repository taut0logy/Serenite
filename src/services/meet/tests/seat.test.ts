import { expect, test } from 'vitest';
import { canResume, type LeftReason } from '../src/domain/seat.js';

test('canResume: null, disconnected, replaced, media_failed, restart yes; left, removed, paused, membership_ended, account_deleted, time_up no; none no', () => {
  const yes: (LeftReason | null)[] = [null, 'disconnected', 'replaced', 'media_failed', 'restart'];
  const no: (LeftReason | 'none')[] = [
    'left',
    'removed',
    'paused',
    'membership_ended',
    'account_deleted',
    'time_up',
    'none',
  ];
  expect(yes.map(canResume).every(Boolean)).toBe(true);
  expect(no.map(canResume).some(Boolean)).toBe(false);
});

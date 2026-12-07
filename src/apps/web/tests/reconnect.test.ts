import { expect, test } from 'vitest';
import { nextDelay, shouldResume, terminalOfClose } from '../src/features/meeting/reconnect';

test('reconnect: delays 1, 2, 4, 8, then 10 s; resume codes vs final codes', () => {
  expect([0, 1, 2, 3, 4, 9].map(nextDelay)).toEqual([1000, 2000, 4000, 8000, 10_000, 10_000]);
  for (const code of [1006, 1011, 0]) expect(shouldResume(code, '')).toBe(true);
  expect(shouldResume(4401, 'session_invalid')).toBe(false);
  expect(shouldResume(4403, '')).toBe(false);
  expect(shouldResume(4410, '')).toBe(false);
  expect(shouldResume(4409, 'replaced')).toBe(false);
});

test('a 4403 close frame carries its terminal reason; unknown or missing reasons stay removed', () => {
  expect(terminalOfClose(4403, 'paused')).toBe('paused');
  expect(terminalOfClose(4403, 'account_deleted')).toBe('account_deleted');
  expect(terminalOfClose(4403, '')).toBe('removed');
  expect(terminalOfClose(4403, 'nonsense')).toBe('removed');
  expect(terminalOfClose(4410, 'paused')).toBe('ended');
  expect(terminalOfClose(1006, '')).toBeUndefined();
});

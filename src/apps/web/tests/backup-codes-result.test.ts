import { expect, test } from 'vitest';
import { codesOf } from '../src/features/account/backup-codes-result';

test('codes come through, errors and empty answers do not', () => {
  expect(codesOf({ data: { backupCodes: ['a-1', 'b-2'] }, error: null })).toEqual({
    codes: ['a-1', 'b-2'],
  });
  const failed = { code: 'auth.reauthentication_required' };
  expect(codesOf({ data: null, error: failed })).toEqual({ error: failed });
  expect(codesOf({ data: { backupCodes: [] }, error: null })).toHaveProperty('error');
  expect(codesOf({ data: null, error: null })).toHaveProperty('error');
});

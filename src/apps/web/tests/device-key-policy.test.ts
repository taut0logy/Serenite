import { expect, test } from 'vitest';
import { deviceKeyIsCurrent } from '../src/features/vault/device-key-policy';

test('a remembered key is only used for the vault version it was saved with', () => {
  expect(deviceKeyIsCurrent(3, 3)).toBe(true);
  expect(deviceKeyIsCurrent(3, 4)).toBe(false);
  expect(deviceKeyIsCurrent(undefined, 1)).toBe(false);
});

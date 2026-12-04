import { expect, test } from 'vitest';
import { managedKeySchema, wrappedKeySchema } from '../src/domain/key-vault.js';

const key = {
  version: 1,
  passphraseWrapped: 'aGVsbG8',
  recoveryWrapped: 'd29y_-bGQ',
  salt: 'c2FsdA',
};

test('wrapped keys are base64url strings of at most 4096 chars with a positive integer version', () => {
  expect(wrappedKeySchema.safeParse(key).success).toBe(true);
  expect(wrappedKeySchema.safeParse({ ...key, salt: 'a'.repeat(4096) }).success).toBe(true);
  for (const bad of [
    { salt: 'a'.repeat(4097) },
    { passphraseWrapped: 'a+b/' },
    { recoveryWrapped: '' },
    { version: 0 },
    { version: 1.5 },
    { version: 2_147_483_648 },
  ]) {
    expect(wrappedKeySchema.safeParse({ ...key, ...bad }).success).toBe(false);
  }
});

test('a managed master key is exactly 32 bytes of canonical base64url', () => {
  const masterKey = Buffer.alloc(32, 7).toString('base64url');
  expect(managedKeySchema.safeParse({ version: 1, masterKey }).success).toBe(true);
  for (const bad of [
    Buffer.alloc(31).toString('base64url'),
    Buffer.alloc(33).toString('base64url'),
    `${masterKey.slice(0, 42)}B`,
    Buffer.alloc(32).toString('base64'),
  ]) {
    expect(managedKeySchema.safeParse({ version: 1, masterKey: bad }).success).toBe(false);
  }
});

import { randomBytes } from 'node:crypto';
import { expect, test } from 'vitest';
import { UnknownKeyIdError } from '../src/application/ports.js';
import { createAesKeySealer } from '../src/infrastructure/aes-key-sealer.js';

const sealer = createAesKeySealer('k1', randomBytes(32).toString('base64'));
const master = randomBytes(32);

test('seal and open round-trip, wrong user id fails', async () => {
  const s = await sealer.seal('user-a', master);
  expect(s.keyId).toBe('k1');
  expect(Buffer.from(s.sealed).includes(master)).toBe(false);
  expect(Buffer.from(await sealer.open('user-a', s))).toEqual(master);
  await expect(sealer.open('user-b', s)).rejects.toThrow();
});

test('tampered sealed key fails to open', async () => {
  const s = await sealer.seal('user-a', master);
  const sealed = Uint8Array.from(s.sealed);
  sealed[20]! ^= 1;
  await expect(sealer.open('user-a', { ...s, sealed })).rejects.toThrow();
});

test('unknown key id fails with a distinct error', async () => {
  const s = await sealer.seal('user-a', master);
  await expect(sealer.open('user-a', { ...s, keyId: 'k0' })).rejects.toBeInstanceOf(
    UnknownKeyIdError,
  );
});

test('server key must be 32 bytes of base64', () => {
  expect(() => createAesKeySealer('k1', randomBytes(16).toString('base64'))).toThrow(
    'KEY_ENCRYPTION_KEY',
  );
  expect(() => createAesKeySealer('k1', 'not base64!')).toThrow('KEY_ENCRYPTION_KEY');
});

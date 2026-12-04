import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { UnknownKeyIdError, type KeySealer } from '../application/ports.js';

const NONCE_BYTES = 12;
const TAG_BYTES = 16;
const ALGORITHM = 'aes-256-gcm';

export function createAesKeySealer(keyId: string, base64Key: string): KeySealer {
  const key = Buffer.from(base64Key, 'base64');
  if (key.length !== 32 || key.toString('base64') !== base64Key) {
    throw new Error('KEY_ENCRYPTION_KEY must be 32 bytes, base64-encoded');
  }
  const seal = (userId: string, plain: Uint8Array) => {
    const nonce = randomBytes(NONCE_BYTES);
    const cipher = createCipheriv(ALGORITHM, key, nonce).setAAD(Buffer.from(userId));
    const body = Buffer.concat([cipher.update(plain), cipher.final()]);
    return { keyId, sealed: Buffer.concat([nonce, body, cipher.getAuthTag()]) };
  };
  const open = (userId: string, s: { keyId: string; sealed: Uint8Array }) => {
    if (s.keyId !== keyId) throw new UnknownKeyIdError(s.keyId);
    const sealed = Buffer.from(s.sealed);
    const decipher = createDecipheriv(ALGORITHM, key, sealed.subarray(0, NONCE_BYTES), {
      authTagLength: TAG_BYTES,
    })
      .setAAD(Buffer.from(userId))
      .setAuthTag(sealed.subarray(-TAG_BYTES));
    return Buffer.concat([
      decipher.update(sealed.subarray(NONCE_BYTES, -TAG_BYTES)),
      decipher.final(),
    ]);
  };
  return {
    seal: (userId, plain) => Promise.resolve().then(() => seal(userId, plain)),
    open: (userId, s) => Promise.resolve().then(() => open(userId, s)),
  };
}

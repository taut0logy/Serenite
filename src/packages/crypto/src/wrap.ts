import { fromBase64Url, toBase64Url, type Bytes } from './base64url.js';
import { UnlockError } from './errors.js';
import { concat, IV_BYTES, KEY_BYTES, random, requireKey, VERSION, wrapKey } from './kdf.js';

const SALT_BYTES = 16;
const MIN_BLOB = 1 + IV_BYTES + 16;

export interface WrappedKey {
  passphraseWrapped: string;
  recoveryWrapped: string;
  salt: string;
}

const passphraseBytes = (value: string) => new TextEncoder().encode(value.normalize('NFKC'));

async function seal(master: Bytes, kek: CryptoKey): Promise<string> {
  const header = Uint8Array.of(VERSION);
  const iv = random(IV_BYTES);
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: header },
    kek,
    master,
  );
  return toBase64Url(concat(header, iv, new Uint8Array(cipher)));
}

async function open(blob: string, kek: CryptoKey): Promise<Bytes> {
  const bytes = fromBase64Url(blob);
  if (bytes.length < MIN_BLOB || bytes[0] !== VERSION) throw new UnlockError();
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: bytes.slice(1, 1 + IV_BYTES), additionalData: bytes.slice(0, 1) },
    kek,
    bytes.slice(1 + IV_BYTES),
  );
  if (plain.byteLength !== KEY_BYTES) throw new UnlockError();
  return new Uint8Array(plain);
}

async function unwrap(wrapped: WrappedKey, secret: Bytes, purpose: string, blob: string) {
  try {
    const salt = fromBase64Url(wrapped.salt);
    if (salt.length !== SALT_BYTES) throw new UnlockError();
    return await open(blob, await wrapKey(secret, salt, purpose));
  } catch {
    throw new UnlockError();
  }
}

export const generateMasterKey = (): Bytes => random(KEY_BYTES);

export async function wrapMasterKey(
  master: Bytes,
  passphrase: string,
  recovery: Bytes,
): Promise<WrappedKey> {
  requireKey(master);
  const salt = random(SALT_BYTES);
  const [byPassphrase, byRecovery] = await Promise.all([
    wrapKey(passphraseBytes(passphrase), salt, 'passphrase'),
    wrapKey(recovery, salt, 'recovery'),
  ]);
  return {
    passphraseWrapped: await seal(master, byPassphrase),
    recoveryWrapped: await seal(master, byRecovery),
    salt: toBase64Url(salt),
  };
}

export const unwrapWithPassphrase = (wrapped: WrappedKey, passphrase: string) =>
  unwrap(wrapped, passphraseBytes(passphrase), 'passphrase', wrapped.passphraseWrapped);

export const unwrapWithRecovery = (wrapped: WrappedKey, recovery: Bytes) =>
  unwrap(wrapped, recovery, 'recovery', wrapped.recoveryWrapped);

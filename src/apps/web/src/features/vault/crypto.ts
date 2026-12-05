const ITERATIONS = 600_000;
const FORMAT = 1;
const SALT_BYTES = 16;
const IV_BYTES = 12;
const KEY_BYTES = 32;

export interface WrappedKey {
  passphraseWrapped: string;
  recoveryWrapped: string;
  salt: string;
}

export type Bytes = Uint8Array<ArrayBuffer>;

export class UnlockError extends Error {}

export const toBase64Url = (bytes: Bytes): string =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');

export const fromBase64Url = (text: string): Bytes =>
  Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));

const random = (length: number) => crypto.getRandomValues(new Uint8Array(length));
const concat = (...parts: Bytes[]) => Uint8Array.from(parts.flatMap((p) => [...p]));
const text = (value: string) => new TextEncoder().encode(value);
const passphraseBytes = (value: string) => text(value.normalize('NFKC'));

async function derive(secret: Bytes, salt: Bytes, purpose: string): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', secret, 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', iterations: ITERATIONS, salt: concat(salt, text(purpose)) },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

async function seal(dataKey: Bytes, kek: CryptoKey): Promise<string> {
  const header = Uint8Array.of(FORMAT);
  const iv = random(IV_BYTES);
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: header },
    kek,
    dataKey,
  );
  return toBase64Url(concat(header, iv, new Uint8Array(cipher)));
}

async function open(blob: string, kek: CryptoKey): Promise<Bytes> {
  try {
    const bytes = fromBase64Url(blob);
    const header = bytes.slice(0, 1);
    if (header[0] !== FORMAT) throw new UnlockError();
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: bytes.slice(1, 1 + IV_BYTES), additionalData: header },
      kek,
      bytes.slice(1 + IV_BYTES),
    );
    return new Uint8Array(plain);
  } catch {
    throw new UnlockError();
  }
}

export const generateDataKey = (): Bytes => random(KEY_BYTES);

export async function wrapDataKey(
  dataKey: Bytes,
  passphrase: string,
  recovery: Bytes,
): Promise<WrappedKey> {
  const salt = random(SALT_BYTES);
  const [byPassphrase, byRecovery] = await Promise.all([
    derive(passphraseBytes(passphrase), salt, 'passphrase'),
    derive(recovery, salt, 'recovery'),
  ]);
  return {
    passphraseWrapped: await seal(dataKey, byPassphrase),
    recoveryWrapped: await seal(dataKey, byRecovery),
    salt: toBase64Url(salt),
  };
}

export async function unwrapWithPassphrase(wrapped: WrappedKey, passphrase: string) {
  try {
    const kek = await derive(
      passphraseBytes(passphrase),
      fromBase64Url(wrapped.salt),
      'passphrase',
    );
    return await open(wrapped.passphraseWrapped, kek);
  } catch {
    throw new UnlockError();
  }
}

export async function unwrapWithRecovery(wrapped: WrappedKey, recovery: Bytes) {
  try {
    const kek = await derive(recovery, fromBase64Url(wrapped.salt), 'recovery');
    return await open(wrapped.recoveryWrapped, kek);
  } catch {
    throw new UnlockError();
  }
}

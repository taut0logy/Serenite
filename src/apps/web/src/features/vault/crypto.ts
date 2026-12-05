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

export class UnlockError extends Error {}

export const toBase64Url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');

export const fromBase64Url = (text: string): Uint8Array =>
  Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));

const random = (length: number) => crypto.getRandomValues(new Uint8Array(length));
const concat = (...parts: Uint8Array[]) => Uint8Array.from(parts.flatMap((p) => [...p]));
const text = (value: string) => new TextEncoder().encode(value);

async function derive(secret: Uint8Array, salt: Uint8Array, purpose: string): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', secret, 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', iterations: ITERATIONS, salt: concat(salt, text(purpose)) },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

async function seal(dataKey: Uint8Array, kek: CryptoKey): Promise<string> {
  const header = Uint8Array.of(FORMAT);
  const iv = random(IV_BYTES);
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: header },
    kek,
    dataKey,
  );
  return toBase64Url(concat(header, iv, new Uint8Array(cipher)));
}

async function open(blob: string, kek: CryptoKey): Promise<Uint8Array> {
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

export const generateDataKey = (): Uint8Array => random(KEY_BYTES);

export async function wrapDataKey(
  dataKey: Uint8Array,
  passphrase: string,
  recovery: Uint8Array,
): Promise<WrappedKey> {
  const salt = random(SALT_BYTES);
  const [byPassphrase, byRecovery] = await Promise.all([
    derive(text(passphrase), salt, 'passphrase'),
    derive(recovery, salt, 'recovery'),
  ]);
  return {
    passphraseWrapped: await seal(dataKey, byPassphrase),
    recoveryWrapped: await seal(dataKey, byRecovery),
    salt: toBase64Url(salt),
  };
}

export async function unwrapWithPassphrase(wrapped: WrappedKey, passphrase: string) {
  const kek = await derive(text(passphrase), fromBase64Url(wrapped.salt), 'passphrase');
  return open(wrapped.passphraseWrapped, kek);
}

export async function unwrapWithRecovery(wrapped: WrappedKey, recovery: Uint8Array) {
  const kek = await derive(recovery, fromBase64Url(wrapped.salt), 'recovery');
  return open(wrapped.recoveryWrapped, kek);
}

import { fromBase64Url, toBase64Url, type Bytes } from './base64url.js';
import { ContextError, DecryptError } from './errors.js';
import { concat, dataKey, IV_BYTES, random, text, VERSION } from './kdf.js';

const MIN_ENVELOPE = 1 + IV_BYTES + 16;

const aad = (context: string) => concat(Uint8Array.of(VERSION), text(context));

function requireContext(context: string) {
  if (context.length === 0) throw new RangeError('context required');
}

export function makeContext(purpose: string, userId: string, recordId?: string): string {
  const parts = recordId === undefined ? [purpose, userId] : [purpose, userId, recordId];
  if (parts.some((part) => part === '' || part.includes(':'))) throw new ContextError();
  return parts.join(':');
}

export async function encrypt(master: Bytes, plaintext: Bytes, context: string): Promise<string> {
  requireContext(context);
  const iv = random(IV_BYTES);
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: aad(context) },
    await dataKey(master),
    plaintext,
  );
  return toBase64Url(concat(Uint8Array.of(VERSION), iv, new Uint8Array(cipher)));
}

export async function decrypt(master: Bytes, envelope: string, context: string): Promise<Bytes> {
  try {
    requireContext(context);
    const bytes = fromBase64Url(envelope);
    if (bytes.length < MIN_ENVELOPE || bytes[0] !== VERSION) throw new DecryptError();
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: bytes.slice(1, 1 + IV_BYTES), additionalData: aad(context) },
      await dataKey(master),
      bytes.slice(1 + IV_BYTES),
    );
    return new Uint8Array(plain);
  } catch {
    throw new DecryptError();
  }
}

export const encryptJson = <T>(master: Bytes, value: T, context: string) =>
  encrypt(master, text(JSON.stringify(value)), context);

export async function decryptJson<T>(master: Bytes, envelope: string, context: string): Promise<T> {
  const plain = await decrypt(master, envelope, context);
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(plain)) as T;
  } catch {
    throw new DecryptError();
  }
}

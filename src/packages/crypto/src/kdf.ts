import type { Bytes } from './base64url.js';

export const VERSION = 1;
export const IV_BYTES = 12;
export const KEY_BYTES = 32;
const ITERATIONS = 600_000;
const DATA_KEY_INFO = 'serenite:data:v1';

export const random = (length: number): Bytes => crypto.getRandomValues(new Uint8Array(length));
export const text = (value: string): Bytes => new TextEncoder().encode(value);

export function concat(...parts: Uint8Array[]): Bytes {
  const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

export function requireKey(key: Uint8Array): void {
  if (key.length !== KEY_BYTES) throw new RangeError('master key must be 32 bytes');
}

export async function wrapKey(secret: Bytes, salt: Bytes, purpose: string): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', secret, 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', iterations: ITERATIONS, salt: concat(salt, text(purpose)) },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function dataKey(master: Bytes): Promise<CryptoKey> {
  requireKey(master);
  const base = await crypto.subtle.importKey('raw', master, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: text(DATA_KEY_INFO) },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

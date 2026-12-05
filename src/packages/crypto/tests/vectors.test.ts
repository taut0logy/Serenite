import { createDecipheriv, hkdfSync, pbkdf2Sync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import {
  decrypt,
  encrypt,
  fromBase64Url,
  unwrapWithPassphrase,
  unwrapWithRecovery,
  type WrappedKey,
} from '../src/index.js';

interface Vectors {
  master: string;
  dataKey: string;
  envelopes: { context: string; plaintext: string; iv: string; envelope: string }[];
  wrapped: WrappedKey & { passphrase: string; recovery: string; master: string };
}
const v = JSON.parse(readFileSync(new URL('./vectors.json', import.meta.url), 'utf8')) as Vectors;
const b = (s: string) => Buffer.from(s, 'base64url');

// FORMAT.md re-implemented with node:crypto only
function nodeOpen(key: Buffer, blob: Buffer, aad: Buffer): Buffer {
  const d = createDecipheriv('aes-256-gcm', key, blob.subarray(1, 13));
  d.setAAD(aad);
  d.setAuthTag(blob.subarray(blob.length - 16));
  return Buffer.concat([d.update(blob.subarray(13, blob.length - 16)), d.final()]);
}
const nodeDataKey = (master: Buffer) =>
  Buffer.from(hkdfSync('sha256', master, Buffer.alloc(0), 'serenite:data:v1', 32));
const nodeKek = (secret: Buffer, salt: Buffer, purpose: string) =>
  pbkdf2Sync(secret, Buffer.concat([salt, Buffer.from(purpose)]), 600000, 32, 'sha256');

describe('fixed vectors', () => {
  test('the data key is the HKDF of the master key', () => {
    expect(nodeDataKey(b(v.master)).equals(b(v.dataKey))).toBe(true);
  });

  test.each(v.envelopes)('envelope %# opens under node:crypto and the package', async (e) => {
    const aad = Buffer.concat([Buffer.from([1]), Buffer.from(e.context)]);
    expect(nodeOpen(b(v.dataKey), b(e.envelope), aad).equals(b(e.plaintext))).toBe(true);
    const plain = await decrypt(fromBase64Url(v.master), e.envelope, e.context);
    expect(Buffer.from(plain).equals(b(e.plaintext))).toBe(true);
  });

  test.each(v.envelopes)('package output %# opens under node:crypto', async (e) => {
    const sealed = await encrypt(fromBase64Url(v.master), fromBase64Url(e.plaintext), e.context);
    const aad = Buffer.concat([Buffer.from([1]), Buffer.from(e.context)]);
    expect(nodeOpen(b(v.dataKey), b(sealed), aad).equals(b(e.plaintext))).toBe(true);
  });

  test('wrapped vectors open under node:crypto and the package; the passphrase is NFD', async () => {
    const w = v.wrapped;
    expect(w.passphrase).not.toBe(w.passphrase.normalize('NFC'));
    const salt = b(w.salt);
    const secret = Buffer.from(w.passphrase.normalize('NFKC'));
    const header = Buffer.from([1]);
    const byPassphrase = nodeOpen(
      nodeKek(secret, salt, 'passphrase'),
      b(w.passphraseWrapped),
      header,
    );
    const byRecovery = nodeOpen(
      nodeKek(b(w.recovery), salt, 'recovery'),
      b(w.recoveryWrapped),
      header,
    );
    expect(byPassphrase.equals(b(w.master))).toBe(true);
    expect(byRecovery.equals(b(w.master))).toBe(true);
    expect(Buffer.from(await unwrapWithPassphrase(w, w.passphrase)).equals(b(w.master))).toBe(true);
    expect(
      Buffer.from(await unwrapWithRecovery(w, fromBase64Url(w.recovery))).equals(b(w.master)),
    ).toBe(true);
  });
});

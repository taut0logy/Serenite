import { describe, expect, test } from 'vitest';
import {
  fromBase64Url,
  generateMasterKey,
  toBase64Url,
  UnlockError,
  unwrapWithPassphrase,
  unwrapWithRecovery,
  wrapMasterKey,
} from '../src/index.js';
import { concat, wrapKey } from '../src/kdf.js';

const recovery = () => crypto.getRandomValues(new Uint8Array(16));
const rec = recovery();

describe('base64url', () => {
  test('round trips every length and rejects non-canonical text', () => {
    for (let n = 0; n < 40; n++) {
      const bytes = crypto.getRandomValues(new Uint8Array(n));
      const text = toBase64Url(bytes);
      expect(text).toBe(Buffer.from(bytes).toString('base64url'));
      expect(fromBase64Url(text)).toEqual(bytes);
    }
    for (const bad of ['A', 'AB==', 'A+/=', 'AB', ' AAA'])
      expect(() => fromBase64Url(bad)).toThrow();
  });
});

describe('wrapping', { timeout: 60_000 }, () => {
  test('round trips with the passphrase and with the recovery secret', async () => {
    const key = generateMasterKey();
    const wrapped = await wrapMasterKey(key, 'correct horse', rec);
    expect(await unwrapWithPassphrase(wrapped, 'correct horse')).toEqual(key);
    expect(await unwrapWithRecovery(wrapped, rec)).toEqual(key);
    for (const value of Object.values(wrapped)) expect(value).toMatch(/^[\w-]+$/);
  });

  test('wrong passphrase or recovery secret throws UnlockError', async () => {
    const wrapped = await wrapMasterKey(generateMasterKey(), 'correct horse', rec);
    await expect(unwrapWithPassphrase(wrapped, 'wrong')).rejects.toBeInstanceOf(UnlockError);
    await expect(unwrapWithRecovery(wrapped, recovery())).rejects.toBeInstanceOf(UnlockError);
  });

  test('NFC and NFD passphrases open the same wrap; edge spaces count', async () => {
    const key = generateMasterKey();
    for (const [composed, decomposed] of [
      ['café', 'café'],
      ['কো', 'কো'],
    ]) {
      const wrapped = await wrapMasterKey(key, composed!, rec);
      expect(await unwrapWithPassphrase(wrapped, decomposed!)).toEqual(key);
    }
    const spaced = await wrapMasterKey(key, '  spaced pass  ', rec);
    expect(await unwrapWithPassphrase(spaced, '  spaced pass  ')).toEqual(key);
    await expect(unwrapWithPassphrase(spaced, 'spaced pass')).rejects.toBeInstanceOf(UnlockError);
  });

  test('damaged blobs, versions and salts throw UnlockError', async () => {
    const wrapped = await wrapMasterKey(generateMasterKey(), 'pw', rec);
    const edit = (blob: string, f: (b: Uint8Array<ArrayBuffer>) => Uint8Array) =>
      toBase64Url(f(fromBase64Url(blob)));
    const blobs = [
      edit(wrapped.passphraseWrapped, (b) => b.fill(b[0]! ^ 1, 0, 1)),
      edit(wrapped.passphraseWrapped, (b) => b.fill(b[1]! ^ 1, 1, 2)),
      edit(wrapped.passphraseWrapped, (b) => b.fill(b[60]! ^ 1, 60)),
      edit(wrapped.passphraseWrapped, (b) => b.slice(0, 40)),
      edit(wrapped.passphraseWrapped, (b) => Uint8Array.of(2, ...b.slice(1))),
      '***',
    ];
    for (const passphraseWrapped of blobs)
      await expect(
        unwrapWithPassphrase({ ...wrapped, passphraseWrapped }, 'pw'),
      ).rejects.toBeInstanceOf(UnlockError);
    await expect(
      unwrapWithRecovery({ ...wrapped, recoveryWrapped: '%%%' }, rec),
    ).rejects.toBeInstanceOf(UnlockError);
    for (const salt of ['*', toBase64Url(new Uint8Array(8))])
      await expect(unwrapWithPassphrase({ ...wrapped, salt }, 'pw')).rejects.toBeInstanceOf(
        UnlockError,
      );
  });

  test('a blob that opens to a wrong-sized key is rejected', async () => {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const kek = await wrapKey(rec, salt, 'recovery');
    const header = Uint8Array.of(1);
    const short = new Uint8Array(
      await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv, additionalData: header },
        kek,
        new Uint8Array(16),
      ),
    );
    const blob = toBase64Url(concat(header, iv, short));
    const wrapped = { passphraseWrapped: blob, recoveryWrapped: blob, salt: toBase64Url(salt) };
    await expect(unwrapWithRecovery(wrapped, rec)).rejects.toBeInstanceOf(UnlockError);
  });
});

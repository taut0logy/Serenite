import { describe, expect, test } from 'vitest';
import {
  decrypt,
  decryptJson,
  DecryptError,
  encrypt,
  encryptJson,
  fromBase64Url,
  makeContext,
  ContextError,
  generateMasterKey,
  toBase64Url,
} from '../src/index.js';

const master = generateMasterKey();
const plain = new TextEncoder().encode('private words');
const ctx = 'diary:u1:e1';

describe('data envelope', () => {
  test('round trips bytes and json; same input gives a fresh envelope', async () => {
    const env = await encrypt(master, plain, ctx);
    expect(await decrypt(master, env, ctx)).toEqual(plain);
    expect(await encrypt(master, plain, ctx)).not.toBe(env);
    const json = await encryptJson(master, { a: [1, 'x'] }, ctx);
    expect(await decryptJson(master, json, ctx)).toEqual({ a: [1, 'x'] });
  });

  test('wrong key fails authentication', async () => {
    const env = await encrypt(master, plain, ctx);
    await expect(decrypt(generateMasterKey(), env, ctx)).rejects.toBeInstanceOf(DecryptError);
  });

  test('wrong purpose, user or record fails', async () => {
    const env = await encrypt(master, plain, ctx);
    for (const other of ['diary:u1:e2', 'diary:u2:e1', 'assessment:u1:e1', 'diary:u1'])
      await expect(decrypt(master, env, other)).rejects.toBeInstanceOf(DecryptError);
  });

  test('flipped bit, truncation and unknown version fail', async () => {
    const bytes = fromBase64Url(await encrypt(master, plain, ctx));
    const bad = (edit: (b: Uint8Array<ArrayBuffer>) => Uint8Array) => {
      const copy = bytes.slice();
      return toBase64Url(edit(copy));
    };
    const cases = [
      bad((b) => b.fill(b[0]! ^ 1, 0, 1)),
      bad((b) => b.fill(b[1]! ^ 1, 1, 2)),
      bad((b) => b.fill(b[13]! ^ 1, 13, 14)),
      bad((b) => b.fill(b[b.length - 1]! ^ 1, b.length - 1)),
      bad((b) => b.slice(0, b.length - 1)),
      bad((b) => b.slice(0, 20)),
      bad(() => new Uint8Array(0)),
      bad((b) => Uint8Array.of(2, ...b.slice(1))),
      '***',
    ];
    for (const env of cases)
      await expect(decrypt(master, env, ctx)).rejects.toBeInstanceOf(DecryptError);
  });

  test('a bad key length or empty context never encrypts; json that is not json fails closed', async () => {
    await expect(encrypt(new Uint8Array(16), plain, ctx)).rejects.toThrow(RangeError);
    await expect(encrypt(master, plain, '')).rejects.toThrow(RangeError);
    await expect(
      decrypt(new Uint8Array(16), await encrypt(master, plain, ctx), ctx),
    ).rejects.toBeInstanceOf(DecryptError);
    await expect(
      decryptJson(master, await encrypt(master, plain, ctx), ctx),
    ).rejects.toBeInstanceOf(DecryptError);
  });

  test('the data key is not the master key', async () => {
    const env = fromBase64Url(await encrypt(master, plain, ctx));
    const raw = await crypto.subtle.importKey('raw', master, 'AES-GCM', false, ['decrypt']);
    const aad = new TextEncoder().encode(`\u0001${ctx}`);
    await expect(
      crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: env.slice(1, 13), additionalData: aad },
        raw,
        env.slice(13),
      ),
    ).rejects.toThrow();
  });

  test('context parts are joined and may not contain a colon or be empty', () => {
    expect(makeContext('diary', 'u1', 'e1')).toBe('diary:u1:e1');
    expect(makeContext('assessment', 'u1')).toBe('assessment:u1');
    for (const args of [
      ['a:b', 'u'],
      ['p', ''],
      ['p', 'u', 'r:x'],
    ] as [string, string, string?][])
      expect(() => makeContext(...args)).toThrow(ContextError);
  });
});

import { describe, expect, test } from 'vitest';
import {
  fromBase64Url,
  generateDataKey,
  toBase64Url,
  unwrapWithPassphrase,
  unwrapWithRecovery,
  UnlockError,
  wrapDataKey,
} from '../src/features/vault/crypto';
import { PHRASE_LENGTH, UnknownWordError } from '../src/features/vault/recovery-phrase';
import { bip39RecoveryPhrase as phrase } from '../src/features/vault/bip39-recovery-phrase';

const recovery = phrase.toBytes(phrase.generate());

describe('wrapping', () => {
  test('round trips with the passphrase and with the recovery phrase', async () => {
    const key = generateDataKey();
    const wrapped = await wrapDataKey(key, 'correct horse', recovery);
    expect(await unwrapWithPassphrase(wrapped, 'correct horse')).toEqual(key);
    expect(await unwrapWithRecovery(wrapped, recovery)).toEqual(key);
  });

  test('wrong passphrase or recovery phrase fails', async () => {
    const wrapped = await wrapDataKey(generateDataKey(), 'correct horse', recovery);
    await expect(unwrapWithPassphrase(wrapped, 'wrong')).rejects.toBeInstanceOf(UnlockError);
    const other = phrase.toBytes(phrase.generate());
    await expect(unwrapWithRecovery(wrapped, other)).rejects.toBeInstanceOf(UnlockError);
  });

  test('tampered blob fails', async () => {
    const wrapped = await wrapDataKey(generateDataKey(), 'pw', recovery);
    const bytes = fromBase64Url(wrapped.passphraseWrapped);
    const last = bytes.length - 1;
    bytes[last] = bytes[last]! ^ 1;
    const tampered = { ...wrapped, passphraseWrapped: toBase64Url(bytes) };
    await expect(unwrapWithPassphrase(tampered, 'pw')).rejects.toBeInstanceOf(UnlockError);
  });

  test('output fits the API blob rules', async () => {
    const wrapped = await wrapDataKey(generateDataKey(), 'pw', recovery);
    for (const value of Object.values(wrapped)) expect(value).toMatch(/^[\w-]+$/);
  });
});

describe('passphrase handling', () => {
  test('edge spaces are part of the passphrase', async () => {
    const key = generateDataKey();
    const wrapped = await wrapDataKey(key, '  spaced pass  ', recovery);
    expect(await unwrapWithPassphrase(wrapped, '  spaced pass  ')).toEqual(key);
    await expect(unwrapWithPassphrase(wrapped, 'spaced pass')).rejects.toBeInstanceOf(UnlockError);
  });

  test.each([
    ['accented', 'café', 'café'],
    ['Bangla vowel sign', 'কো', 'কো'],
  ])('%s passphrase opens the same in NFC and NFD', async (_, composed, decomposed) => {
    const key = generateDataKey();
    const wrapped = await wrapDataKey(key, composed, recovery);
    expect(await unwrapWithPassphrase(wrapped, decomposed)).toEqual(key);
  });
});

describe('damaged input', () => {
  const flip = (blob: string, at: number) => {
    const bytes = fromBase64Url(blob);
    bytes[at] = bytes[at]! ^ 1;
    return toBase64Url(bytes);
  };

  test.each([
    ['format byte', 0],
    ['IV', 1],
  ])('tampered %s fails', async (_, at) => {
    const wrapped = await wrapDataKey(generateDataKey(), 'pw', recovery);
    const tampered = { ...wrapped, passphraseWrapped: flip(wrapped.passphraseWrapped, at) };
    await expect(unwrapWithPassphrase(tampered, 'pw')).rejects.toBeInstanceOf(UnlockError);
  });

  test('malformed blob or salt throws UnlockError, not a decoding error', async () => {
    const wrapped = await wrapDataKey(generateDataKey(), 'pw', recovery);
    const bad = { ...wrapped, passphraseWrapped: '***', recoveryWrapped: '%%%' };
    await expect(unwrapWithPassphrase(bad, 'pw')).rejects.toBeInstanceOf(UnlockError);
    await expect(unwrapWithRecovery(bad, recovery)).rejects.toBeInstanceOf(UnlockError);
    await expect(unwrapWithPassphrase({ ...wrapped, salt: '*' }, 'pw')).rejects.toBeInstanceOf(
      UnlockError,
    );
  });
});

describe('recovery phrase', () => {
  test('generates twelve words that parse back to the same bytes', () => {
    const words = phrase.generate();
    expect(words).toHaveLength(PHRASE_LENGTH);
    expect(phrase.toBytes(words.map((w) => ` ${w.toUpperCase()} `))).toEqual(phrase.toBytes(words));
  });

  test('rejects a bad checksum', () => {
    expect(() => phrase.toBytes(Array<string>(12).fill('abandon'))).toThrow(UnknownWordError);
    expect(() => phrase.toBytes([...Array<string>(11).fill('abandon'), 'about'])).not.toThrow();
  });

  test('rejects unknown words and wrong length', () => {
    const words = phrase.generate();
    expect(() => phrase.toBytes([...words.slice(1), 'notaword'])).toThrow(UnknownWordError);
    expect(() => phrase.toBytes(words.slice(1))).toThrow(UnknownWordError);
  });
});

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

describe('recovery phrase', () => {
  test('generates twelve words that parse back to the same bytes', () => {
    const words = phrase.generate();
    expect(words).toHaveLength(PHRASE_LENGTH);
    expect(phrase.toBytes(words.map((w) => ` ${w.toUpperCase()} `))).toEqual(phrase.toBytes(words));
  });

  test('rejects unknown words and wrong length', () => {
    const words = phrase.generate();
    expect(() => phrase.toBytes([...words.slice(1), 'notaword'])).toThrow(UnknownWordError);
    expect(() => phrase.toBytes(words.slice(1))).toThrow(UnknownWordError);
  });
});

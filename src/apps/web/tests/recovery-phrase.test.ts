import { describe, expect, test } from 'vitest';
import { PHRASE_LENGTH, UnknownWordError } from '../src/features/vault/recovery-phrase';
import { bip39RecoveryPhrase as phrase } from '../src/features/vault/bip39-recovery-phrase';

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

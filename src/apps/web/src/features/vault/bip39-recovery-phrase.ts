import { generateMnemonic, mnemonicToEntropy } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english.js';
import { PHRASE_LENGTH, UnknownWordError, type RecoveryPhrase } from './recovery-phrase';

export const bip39RecoveryPhrase: RecoveryPhrase = {
  generate: () => generateMnemonic(wordlist, 128).split(' '),
  toBytes(words) {
    const phrase = words
      .map((w) => w.trim().toLowerCase())
      .filter(Boolean)
      .join(' ');
    try {
      if (phrase.split(' ').length !== PHRASE_LENGTH) throw new UnknownWordError();
      return Uint8Array.from(mnemonicToEntropy(phrase, wordlist));
    } catch {
      throw new UnknownWordError();
    }
  },
};

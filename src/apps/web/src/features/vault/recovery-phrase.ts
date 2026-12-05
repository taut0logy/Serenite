export const PHRASE_LENGTH = 12;

export interface RecoveryPhrase {
  generate(): string[];
  toBytes(words: string[]): Uint8Array;
}

export class UnknownWordError extends Error {}

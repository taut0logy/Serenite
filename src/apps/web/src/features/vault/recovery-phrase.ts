import type { Bytes } from './crypto';
export const PHRASE_LENGTH = 12;

export interface RecoveryPhrase {
  generate(): string[];
  toBytes(words: string[]): Bytes;
}

export class UnknownWordError extends Error {}

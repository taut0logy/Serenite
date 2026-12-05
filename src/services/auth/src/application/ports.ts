import type { EventDef } from '@serenite/contracts';
import type { Reauth } from '../domain/account.js';
import type { SealedKey, StoredKey } from '../domain/key-vault.js';

export interface EventPublisher {
  publish<T>(
    def: EventDef<T>,
    args: { subject: string; data: T; aggregateVersion?: number },
  ): Promise<void>;
}

export type Clock = () => Date;

export interface UserPurge {
  // `onDeleted` runs inside the deleting transaction.
  deleteUnverified(
    createdBefore: Date,
    limit: number,
    onDeleted: (userId: string) => Promise<void>,
  ): Promise<number>;
}

export interface KeyVault {
  find(userId: string): Promise<StoredKey | null>;
  // Returns false, storing nothing, on a lower version or a disallowed mode change.
  save(userId: string, key: StoredKey, allowModeChange: boolean): Promise<boolean>;
}

export interface KeySealer {
  seal(userId: string, key: Uint8Array): Promise<SealedKey>;
  open(userId: string, s: SealedKey): Promise<Uint8Array>;
}

export class UnknownKeyIdError extends Error {
  constructor(keyId: string) {
    super(`sealed key uses unknown server key id ${keyId}`);
    this.name = 'UnknownKeyIdError';
  }
}

export type SessionStart = (sessionId: string) => Promise<Date | null>;

export type ReauthState = (headers: Headers) => Promise<Reauth | null>;

import type { EventDef } from '@serenite/contracts';
import type { Reauth } from '../domain/account.js';
import type { WrappedKey } from '../domain/key-vault.js';

export interface EventPublisher {
  publish<T>(def: EventDef<T>, args: { subject: string; data: T }): Promise<void>;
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
  find(userId: string): Promise<WrappedKey | null>;
  // Returns false, storing nothing, when a higher version is already stored.
  save(userId: string, key: WrappedKey): Promise<boolean>;
}

export type ReauthState = (headers: Headers) => Promise<Reauth | null>;

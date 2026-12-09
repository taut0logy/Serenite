import type { EventDef, Role } from '@serenite/contracts';
import type { Reauth } from '../domain/account.js';
import type { UserCursor, UserFilter } from '../domain/admin-users.js';
import type { AuditCursor, AuditEntry, AuditFilter } from '../domain/audit.js';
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

export interface AuditStore {
  append(entry: AuditEntry): Promise<void>;
  // Newest first, after the cursor when given.
  list(filter: AuditFilter, limit: number, after?: AuditCursor): Promise<AuditEntry[]>;
  purgeBefore(cutoff: Date): Promise<number>;
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  createdAt: Date;
  roles: Role[];
  banned: boolean;
  banExpires: Date | null;
  lastSignInAt: Date | null;
}

export interface AdminSession {
  id: string;
  device: string | null;
  lastSeenAt: Date;
}

export interface AdminTx {
  // Serializes admin mutations so the last-admin rule cannot be raced.
  lockAdmins(): Promise<void>;
  user(id: string): Promise<AdminUser | null>;
  activeAdmins(now: Date): Promise<number>;
  setRoles(id: string, roles: Role[]): Promise<void>;
  ban(id: string, reason: string, until: Date | null): Promise<void>;
  unban(id: string): Promise<void>;
  revokeSessions(id: string): Promise<void>;
  resetTwoFactor(id: string): Promise<void>;
  deleteUser(id: string): Promise<void>;
  audit(entry: AuditEntry): Promise<void>;
  events: EventPublisher;
}

export interface AdminUsers {
  list(filter: UserFilter, now: Date, limit: number, after?: UserCursor): Promise<AdminUser[]>;
  find(id: string): Promise<(AdminUser & { sessions: AdminSession[] }) | null>;
  byEmail(email: string): Promise<AdminUser | null>;
  expiredBans(now: Date, limit: number): Promise<string[]>;
  transaction<T>(fn: (tx: AdminTx) => Promise<T>): Promise<T>;
}

export type VerificationMailer = (email: string) => Promise<void>;

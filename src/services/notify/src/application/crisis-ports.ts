import type { CrisisEntry, CrisisStatus } from '../domain/crisis-version.js';
import type { PendingEvent } from './ports.js';

export interface CrisisVersion {
  id: string;
  entries: CrisisEntry[];
  status: CrisisStatus;
  draftedBy: string;
  signedBy: string | null;
  signedAt: Date | null;
  liveAt: Date | null;
  verifiedOn: string | null;
  createdAt: Date;
}

export interface CrisisTx {
  lock(id: string): Promise<CrisisVersion | null>;
  insertDraft(entries: CrisisEntry[], draftedBy: string): Promise<CrisisVersion>;
  markSigned(
    id: string,
    s: { signedBy: string; signedAt: Date; liveAt: Date; verifiedOn: string },
  ): Promise<void>;
  activate(id: string): Promise<void>;
  cancel(id: string): Promise<void>;
  adminsExcluding(userId: string): Promise<number>;
  isAdmin(userId: string): Promise<boolean>;
  emit(events: PendingEvent[]): Promise<void>;
}

export interface CrisisStore {
  active(): Promise<CrisisVersion | null>;
  open(): Promise<CrisisVersion[]>;
  dueIds(now: Date): Promise<string[]>;
  tx<T>(work: (tx: CrisisTx) => Promise<T>): Promise<T>;
}

export interface ResponderRow {
  userId: string;
  name: string;
  push: boolean;
  email: boolean;
  lastActiveAt: Date | null;
}

export interface ResponderReader {
  list(): Promise<ResponderRow[]>;
}

export interface AdminCtx {
  actorId: string;
  requestId: string;
}

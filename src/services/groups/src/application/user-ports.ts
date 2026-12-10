import type { PendingEvent } from './pending-event.js';

export interface Actor {
  userId: string;
  roles: string[];
}

export interface DirectoryUpdate {
  userId: string;
  name?: { value: string; version: number };
  roles?: { value: string[]; version: number };
  suspended?: { value: boolean; version: number };
}

export interface UserDirectory {
  // Ignores a value whose version is not newer.
  apply(update: DirectoryUpdate): Promise<{ lostFacilitator: boolean; lostStaff: boolean }>;
  name(userId: string): Promise<string | null>;
  names(userIds: string[]): Promise<Map<string, string>>;
  facilitators(): Promise<Array<{ userId: string; name: string }>>;
}

export interface UserDataPurge {
  // Call before any group lock so the order stays user then group.
  lock(userId: string): Promise<void>;
  purge(userId: string, now: Date, events: PendingEvent[]): Promise<void>;
}

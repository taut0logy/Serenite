import type { AnnouncementChannel, Audience, Localized } from '../domain/announcement.js';
import type { InboxStore, PendingEvent, TargetDirectory } from './ports.js';

export interface Announcement {
  id: string;
  title: Localized;
  body: Localized;
  audience: Audience;
  channels: AnnouncementChannel[];
  service: boolean;
  sendAt: Date;
  sentAt: Date | null;
  cancelledAt: Date | null;
  createdBy: string;
  createdAt: Date;
}

export type NewAnnouncement = Pick<
  Announcement,
  'title' | 'body' | 'audience' | 'channels' | 'service' | 'sendAt' | 'createdBy'
>;

export interface AnnouncementTx {
  createdSince(since: Date): Promise<number>;
  insert(a: NewAnnouncement): Promise<Announcement>;
  // skipLocked: a row another instance is sending reads as missing.
  lock(id: string, skipLocked: boolean): Promise<Announcement | null>;
  cancel(id: string, at: Date): Promise<void>;
  markSent(id: string, at: Date): Promise<void>;
  audience(audience: Audience): Promise<string[]>;
  inbox: InboxStore;
  targets: TargetDirectory;
  emit(events: PendingEvent[]): Promise<void>;
}

export interface AnnouncementStore {
  list(limit: number): Promise<Announcement[]>;
  audienceCount(audience: Audience): Promise<number>;
  dueIds(now: Date): Promise<string[]>;
  tx<T>(work: (tx: AnnouncementTx) => Promise<T>): Promise<T>;
}

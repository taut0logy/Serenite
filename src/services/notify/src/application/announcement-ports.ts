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
  lock(id: string): Promise<Announcement | null>;
  cancel(id: string, at: Date): Promise<void>;
  markSent(id: string, at: Date): Promise<void>;
  inbox: InboxStore;
  targets: TargetDirectory;
  emit(events: PendingEvent[]): Promise<void>;
}

export interface AnnouncementStore {
  list(limit: number): Promise<Announcement[]>;
  audienceCount(audience: Audience): Promise<number>;
  dueIds(now: Date): Promise<string[]>;
  // Lease: one instance sends a row; a crashed sender is retried after the lease runs out.
  claim(id: string, now: Date): Promise<Announcement | null>;
  audience(audience: Audience): Promise<string[]>;
  tx<T>(work: (tx: AnnouncementTx) => Promise<T>): Promise<T>;
}

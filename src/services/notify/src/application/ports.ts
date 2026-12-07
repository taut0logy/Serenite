import type { EventDef, NotificationKind, NotificationRef } from '@serenite/contracts';
import type { Preferences } from '../domain/preferences.js';
import type { Member } from '../domain/recipients.js';
export interface OutgoingMail {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface MailSender {
  send(m: OutgoingMail): Promise<{ messageId: string }>;
}

// message is safe to log; detail may quote addresses and only goes to the delivery record.
export class MailError extends Error {
  constructor(
    message: string,
    readonly permanent: boolean,
    readonly detail?: string,
  ) {
    super(message);
  }
}

export type DeliveryStatus = 'sent' | 'failed' | 'suppressed' | 'throttled';

export interface Delivery {
  eventId: string;
  template: string;
  to: string;
  status: DeliveryStatus;
  messageId?: string;
  error?: string;
}

export interface DeliveryLog {
  isSuppressed(to: string): Promise<boolean>;
  sentWithin(to: string, minutes: number): Promise<number>;
  record(d: Delivery): Promise<void>;
  suppress(to: string, reason: string): Promise<void>;
}

export type SupportStatus = 'open' | 'claimed' | 'closed';

export interface SupportView {
  threadId: string;
  status: SupportStatus;
  holderId: string | null;
}

export interface RecipientView {
  userId: string;
  email: string;
  name: string;
  roles: string[];
}

// Every write is guarded per key: an event with an older version changes nothing.
export interface ProjectionStore {
  upsertRecipient(
    userId: string,
    fields: { email?: string; name: string },
    version: number,
  ): Promise<void>;
  setRoles(userId: string, roles: string[], version: number): Promise<void>;
  upsertMember(groupId: string, userId: string, version: number): Promise<void>;
  removeMember(groupId: string, userId: string, version: number): Promise<void>;
  applyGroup(
    groupId: string,
    group: { status: 'active' | 'archived'; facilitatorId: string | null },
    version: number,
  ): Promise<void>;
  applySupport(memberId: string, state: SupportView, version: number): Promise<void>;
  members(groupId: string): Promise<Member[]>;
  paused(userIds: string[]): Promise<Set<string>>;
  usersWithRole(role: string): Promise<string[]>;
  recipient(userId: string): Promise<RecipientView | null>;
  holder(threadId: string): Promise<string | null>;
}

export interface PendingEvent {
  def: EventDef<never>;
  data: never;
}

export const pending = <T>(def: EventDef<T>, data: T): PendingEvent =>
  ({ def, data: def.data.parse(data) }) as unknown as PendingEvent;

export interface UserDataPurge {
  // Emits the events only the first time a user is purged.
  purge(userId: string, events: PendingEvent[]): Promise<void>;
}

export interface InboxRow {
  userId: string;
  kind: NotificationKind;
  ref: NotificationRef;
  dedupeKey: string;
  createdAt: Date;
}

export interface ChannelPlan {
  email: boolean;
  pushDevices: string[];
}

export interface InboxStore {
  // Returns the ids of rows newly inserted; a repeated dedupe key is skipped.
  create(rows: InboxRow[], plan: (row: InboxRow) => ChannelPlan): Promise<string[]>;
}

export interface DeliveryTarget {
  prefs: Preferences;
  hasEmail: boolean;
  deviceIds: string[];
}

// Only users with a recipient row appear in the result.
export interface TargetDirectory {
  load(userIds: string[]): Promise<Map<string, DeliveryTarget>>;
}

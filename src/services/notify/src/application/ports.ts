import type { EventDef, NotificationKind, NotificationRef } from '@serenite/contracts';
import type { Preferences } from '../domain/preferences.js';
import type { AnnouncementText, Locale } from '../domain/copy.js';
import type { Member } from '../domain/recipients.js';
export interface OutgoingMail {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export type DeliveryResult = 'sent' | 'retry' | 'failed' | 'expired' | 'gone' | 'skipped';

export interface Signals {
  delivery(channel: 'email' | 'push', result: DeliveryResult): void;
  escalationUnreached(): void;
}

export interface MailSender {
  send(m: OutgoingMail): Promise<{ messageId: string }>;
}

export interface SmsSender {
  send(m: { to: string; template: string; text: string }): Promise<void>;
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

// Older event versions are ignored so replays cannot regress state.
export interface ProjectionStore {
  upsertRecipient(
    userId: string,
    fields: { email?: string; name: string },
    version: number,
  ): Promise<void>;
  setRoles(userId: string, roles: string[], version: number): Promise<void>;
  setSuspended(userId: string, suspended: boolean, version: number): Promise<void>;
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
  create(rows: InboxRow[], plan: (row: InboxRow) => ChannelPlan): Promise<string[]>;
}

export interface DeliveryTarget {
  suspended: boolean;
  prefs: Preferences;
  hasEmail: boolean;
  deviceIds: string[];
}

export interface TargetDirectory {
  load(userIds: string[]): Promise<Map<string, DeliveryTarget>>;
}

export interface PushDevice {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

export type PushResult = 'sent' | 'gone' | 'retry' | 'failed';

export interface PushSender {
  send(
    device: { endpoint: string; p256dh: string; auth: string },
    payload: string,
    opts: { ttlSec: number; urgency: 'normal' | 'high'; topic?: string },
  ): Promise<PushResult>;
}

export interface DueTask {
  id: string;
  channel: 'email' | 'push';
  deviceId: string | null;
  attempts: number;
  kind: NotificationKind;
  ref: NotificationRef;
  userId: string;
  createdAt: Date;
}

export type TaskUpdate =
  | { status: 'sent' | 'expired' }
  | { status: 'failed'; errorCode: string }
  | { status: 'pending'; attempts: number; nextAt: Date; errorCode: string };

export interface TaskTx {
  deliveries: DeliveryLog;
  target(
    userId: string,
  ): Promise<{ email: string; name: string; locale: Locale; suspended: boolean } | null>;
  announcement(id: string): Promise<AnnouncementText | null>;
  device(id: string): Promise<PushDevice | null>;
  removeDevice(id: string): Promise<void>;
  touchDevice(id: string, at: Date): Promise<void>;
}

export interface TaskStore {
  // Locked while work runs so two dispatchers never send one task.
  claimDue(now: Date, work: (task: DueTask, tx: TaskTx) => Promise<TaskUpdate>): Promise<boolean>;
  deleteOlder(cut: { notificationsBefore: Date; tasksFinishedBefore: Date }): Promise<void>;
}

export type NotifyErrorCode =
  | 'notify.version_conflict'
  | 'notify.validation'
  | 'notify.push_endpoint'
  | 'notify.not_found'
  | 'crisis.second_admin_required'
  | 'crisis.invalid_state'
  | 'notify.announcement_limit'
  | 'notify.announcement_state';

export class NotifyError extends Error {
  constructor(readonly code: NotifyErrorCode) {
    super(code);
  }
}

export interface InboxItem {
  id: string;
  kind: NotificationKind;
  ref: NotificationRef;
  createdAt: Date;
  readAt: Date | null;
  announcement: AnnouncementText | null;
}

export interface InboxReader {
  list(userId: string, limit: number, cursor?: string): Promise<InboxItem[]>;
  unread(userId: string, cap: number): Promise<number>;
  markRead(userId: string, ids: string[] | 'all'): Promise<void>;
}

export interface PreferenceStore {
  get(userId: string): Promise<Preferences>;
  save(userId: string, prefs: Preferences, expectedVersion: number): Promise<boolean>;
  seedDefaults(userId: string, d: { locale: 'en' | 'bn'; timeZone: string }): Promise<boolean>;
}

export interface DeviceSummary {
  id: string;
  kind: 'webpush';
  createdAt: Date;
  lastSuccessAt: Date | null;
}

export interface NewDevice {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface DeviceStore {
  list(userId: string): Promise<DeviceSummary[]>;
  upsert(userId: string, device: NewDevice, max: number): Promise<string>;
  remove(userId: string, id: string): Promise<boolean>;
}

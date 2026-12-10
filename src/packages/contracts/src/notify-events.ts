import { z } from 'zod';
import { defineEvent } from './events.js';

export const NOTIFICATION_KINDS = [
  'session_reminder_24h',
  'session_reminder_15m',
  'session_live',
  'reassess_due',
  'support_request',
  'support_message',
  'support_claimed',
  'support_reply',
  'rematch_proposed',
  'announcement',
  'removed_by_staff',
  'moved_by_staff',
] as const;

export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

const id = z.string().min(1);

export const NotificationRef = z.strictObject({
  groupId: id.optional(),
  occurrenceId: id.optional(),
  threadId: id.optional(),
  proposalId: id.optional(),
  announcementId: id.optional(),
});
export type NotificationRef = z.infer<typeof NotificationRef>;

export const NotificationCreated = defineEvent({
  service: 'notify',
  aggregate: 'notification',
  name: 'created',
  version: 1,
  data: z.strictObject({
    notificationId: id,
    userId: id,
    kind: z.enum(NOTIFICATION_KINDS),
    createdAt: z.iso.datetime(),
  }),
});

export const NotifyUserPurged = defineEvent({
  service: 'notify',
  aggregate: 'user',
  name: 'purged',
  version: 1,
  data: z.strictObject({ userId: id }),
});

const FALLBACK = '/notifications';

export function notificationPath(kind: NotificationKind, ref: NotificationRef): string {
  const { groupId, occurrenceId, threadId } = ref;
  switch (kind) {
    case 'session_reminder_24h':
      return groupId ? `/groups/${groupId}` : FALLBACK;
    case 'session_reminder_15m':
    case 'session_live':
      return groupId && occurrenceId ? `/groups/${groupId}/sessions/${occurrenceId}` : FALLBACK;
    case 'reassess_due':
      return '/assessment';
    case 'support_request':
    case 'support_message':
      return threadId ? `/support/queue/${threadId}` : FALLBACK;
    case 'support_claimed':
    case 'support_reply':
      return '/support';
    case 'rematch_proposed':
    case 'moved_by_staff':
      return '/groups/mine';
    case 'announcement':
    case 'removed_by_staff':
      return FALLBACK;
  }
}

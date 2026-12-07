import { staffRecipients } from '../domain/recipients.js';
import { createNotifications } from './create-notifications.js';
import type { TriggerDeps } from './on-reminder-due.js';
import type { Signals } from './ports.js';

export interface SupportLog {
  error(obj: Record<string, unknown>, msg: string): void;
}

export async function onSupportOpened(
  deps: TriggerDeps & { log: SupportLog; signals: Pick<Signals, 'escalationUnreached'> },
  e: { threadId: string; memberId: string },
  version: number,
  now: Date,
): Promise<void> {
  const responders = (await deps.store.usersWithRole('responder')).filter((u) => u !== e.memberId);
  const userIds = staffRecipients(responders, await deps.store.usersWithRole('admin'));
  if (userIds.length === 0) {
    deps.log.error({ threadId: e.threadId }, 'support opened with no staff');
    deps.signals.escalationUnreached();
  }
  await createNotifications(
    deps,
    {
      kind: 'support_request',
      userIds,
      ref: { threadId: e.threadId },
      dedupeKey: () => `support_request:${e.threadId}:${version}`,
    },
    now,
  );
}

export async function onSupportClaimed(
  deps: TriggerDeps,
  e: { threadId: string; memberId: string },
  version: number,
  now: Date,
): Promise<void> {
  await createNotifications(
    deps,
    {
      kind: 'support_claimed',
      userIds: [e.memberId],
      ref: { threadId: e.threadId },
      dedupeKey: () => `support_claimed:${e.threadId}:${version}`,
    },
    now,
  );
}

export async function onSupportMessage(
  deps: TriggerDeps,
  e: { threadId: string; memberId: string; messageId: string; senderId: string },
  now: Date,
): Promise<void> {
  const fromMember = e.senderId === e.memberId;
  const holder = fromMember ? await deps.store.holder(e.threadId) : null;
  await createNotifications(
    deps,
    {
      kind: fromMember ? 'support_message' : 'support_reply',
      userIds: fromMember ? (holder ? [holder] : []) : [e.memberId],
      ref: { threadId: e.threadId },
      dedupeKey: () => `support:${e.messageId}`,
    },
    now,
  );
}

import type { NotificationKind } from '@serenite/contracts';
import { KIND_SPEC } from '../domain/kinds.js';
import { sessionRecipients } from '../domain/recipients.js';
import { createNotifications, type NotifyDeps } from './create-notifications.js';
import type { ProjectionStore } from './ports.js';

export type Reminder =
  | {
      kind: 'session';
      offset: '24h' | '15m';
      occurrenceId: string;
      groupId: string;
      startsAt: string;
    }
  | { kind: 'reassess'; userId: string; dueAt: string };

export interface TriggerDeps extends NotifyDeps {
  store: ProjectionStore;
}

export async function recipientsOf(store: ProjectionStore, groupId: string): Promise<string[]> {
  const members = await store.members(groupId);
  const paused = await store.paused(members.map((m) => m.userId));
  return sessionRecipients(members, paused);
}

export async function onReminderDue(
  deps: TriggerDeps,
  reminder: Reminder,
  now: Date,
): Promise<void> {
  if (reminder.kind === 'reassess') {
    await createNotifications(
      deps,
      {
        kind: 'reassess_due',
        userIds: [reminder.userId],
        ref: {},
        dedupeKey: () => `reassess:${Date.parse(reminder.dueAt)}`,
      },
      now,
    );
    return;
  }
  const kind: NotificationKind = `session_reminder_${reminder.offset}`;
  const startsAt = Date.parse(reminder.startsAt);
  const firedAt = startsAt - (reminder.offset === '24h' ? 24 : 0.25) * 3_600_000;
  if (now.getTime() >= startsAt || now.getTime() - firedAt > KIND_SPEC[kind].lifetimeMs) return;
  await createNotifications(
    deps,
    {
      kind,
      userIds: await recipientsOf(deps.store, reminder.groupId),
      ref: { groupId: reminder.groupId, occurrenceId: reminder.occurrenceId },
      dedupeKey: () => `${kind}:${reminder.occurrenceId}:${startsAt}`,
    },
    now,
  );
}

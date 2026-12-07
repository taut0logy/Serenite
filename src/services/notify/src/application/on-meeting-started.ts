import { KIND_SPEC } from '../domain/kinds.js';
import { createNotifications } from './create-notifications.js';
import { recipientsOf, type TriggerDeps } from './on-reminder-due.js';

export async function onMeetingStarted(
  deps: TriggerDeps,
  m: { occurrenceId: string; groupId: string; startedAt: string },
  now: Date,
): Promise<void> {
  if (now.getTime() - Date.parse(m.startedAt) > KIND_SPEC.session_live.lifetimeMs) return;
  await createNotifications(
    deps,
    {
      kind: 'session_live',
      userIds: await recipientsOf(deps.store, m.groupId),
      ref: { groupId: m.groupId, occurrenceId: m.occurrenceId },
      dedupeKey: () => `session_live:${m.occurrenceId}`,
    },
    now,
  );
}

import { createNotifications, type NotifyDeps } from './create-notifications.js';

export async function onRematchProposed(
  deps: NotifyDeps,
  e: { proposalId: string; userId: string },
  now: Date,
): Promise<void> {
  await createNotifications(
    deps,
    {
      kind: 'rematch_proposed',
      userIds: [e.userId],
      ref: { proposalId: e.proposalId },
      dedupeKey: () => `rematch:${e.proposalId}`,
    },
    now,
  );
}

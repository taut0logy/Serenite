import { createNotifications, type NotifyDeps } from './create-notifications.js';

export async function onStaffMembershipChange(
  deps: NotifyDeps,
  kind: 'removed_by_staff' | 'moved_by_staff',
  e: { userId: string; groupId: string; byAdmin?: true | undefined },
  version: number,
  now: Date,
): Promise<void> {
  if (!e.byAdmin) return;
  await createNotifications(
    deps,
    {
      kind,
      userIds: [e.userId],
      ref: { groupId: e.groupId },
      dedupeKey: () => `${kind}:${e.groupId}:${version}`,
    },
    now,
  );
}

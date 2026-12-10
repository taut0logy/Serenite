import { createNotifications, type NotifyDeps } from './create-notifications.js';

// A staff move ends the old membership as "rematched"; a plain removal as "left".
export async function onStaffMembershipChange(
  deps: NotifyDeps,
  e: { userId: string; groupId: string; reason: string; byAdmin?: true | undefined },
  version: number,
  now: Date,
): Promise<void> {
  if (!e.byAdmin) return;
  const kind = e.reason === 'rematched' ? 'moved_by_staff' : 'removed_by_staff';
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

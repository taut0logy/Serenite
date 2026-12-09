import { MembershipLeft } from '@serenite/contracts';
import { enqueue } from '@serenite/service-kit';
import { pending } from '../application/ports.js';
import type { LeftReason } from '../generated/prisma/client.js';
import type { Tx } from './prisma.js';
import { withdrawPending } from './prisma-suggestion-store.js';

// Version per (group, user): join is 2n-1, its matching leave 2n.
export const pairVersion = async (tx: Tx, groupId: string, userId: string): Promise<number> =>
  tx.membership.count({ where: { groupId, userId } });

export async function endMemberships(
  tx: Tx,
  where: { groupId?: string; userId?: string },
  reason: LeftReason,
  now: Date,
  byAdmin = false,
): Promise<number> {
  const active = await tx.membership.updateManyAndReturn({
    where: { ...where, leftAt: null },
    data: { leftAt: now, leftReason: reason },
  });
  for (const { groupId, userId } of active) {
    const data = pending(MembershipLeft, {
      groupId,
      userId,
      leftAt: now.toISOString(),
      reason,
      ...(byAdmin && { byAdmin: true as const }),
    });
    await enqueue(tx, data.def, {
      subject: userId,
      aggregateVersion: 2 * (await pairVersion(tx, groupId, userId)),
      data: data.data,
    });
    if (reason === 'left' || reason === 'group_archived') {
      await withdrawPending(tx, userId, now, groupId);
    }
  }
  return active.length;
}

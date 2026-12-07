import { enqueue } from '@serenite/service-kit';
import type { UserDataPurge } from '../application/ports.js';
import type { Tx } from './prisma.js';
import { lockUser } from './user-lock.js';

// Runs in the consumer transaction; the tombstone blocks re-emitting or resurrecting on replay.
export const createUserPurge = (tx: Tx): UserDataPurge => ({
  async purge(userId, events) {
    await lockUser(tx, userId);
    await tx.userProfile.deleteMany({ where: { userId } });
    await tx.membership.deleteMany({ where: { userId } });
    await tx.rematchProposal.deleteMany({ where: { userId } });
    await tx.rematchCooldown.deleteMany({ where: { userId } });
    await tx.$executeRawUnsafe(
      "delete from kit.outbox_event where subject = $1 and type <> 'matcher.user.purged.v1'",
      userId,
    );
    const first = await tx.purgedUser.createMany({ data: [{ userId }], skipDuplicates: true });
    if (first.count === 0) return;
    for (const { def, data } of events) {
      await enqueue(tx, def, { subject: userId, aggregateVersion: 1, data });
    }
  },
});

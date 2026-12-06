import { enqueue } from '@serenite/service-kit';
import { GroupsUserPurged, MembershipLeft } from '@serenite/contracts';
import type { UserDataPurge } from '../application/ports.js';
import { supportOpened } from '../application/open-thread.js';
import { releaseHeld } from './prisma-support-store.js';
import { endMemberships } from './membership-ending.js';
import type { Tx } from './prisma.js';
import { lockUser } from './user-lock.js';

// Runs inside the consumer's transaction; kit rows hold replayed bodies and full envelopes.
export const createUserPurge = (tx: Tx): UserDataPurge => ({
  lock: async (userId) => {
    await lockUser(tx, userId);
  },
  async purge(userId, now, events) {
    await lockUser(tx, userId);
    await tx.userDirectory.deleteMany({ where: { userId } });
    await tx.joinToken.deleteMany({ where: { userId } });
    await tx.attendanceView.deleteMany({ where: { userId } });
    await tx.$executeRawUnsafe('delete from kit.idempotency_key where user_id = $1', userId);
    // The purged event and an earlier purge's deleted-left events stay (R18).
    await tx.$executeRawUnsafe(
      `delete from kit.outbox_event where subject = $1 and type <> $2
         and not (type = $3 and envelope->'data'->>'reason' = 'deleted')`,
      userId,
      GroupsUserPurged.type,
      MembershipLeft.type,
    );
    await tx.rematchSuggestion.deleteMany({ where: { userId } });
    await tx.supportThread.deleteMany({ where: { memberId: userId } });
    await tx.supportMessage.updateMany({ where: { senderId: userId }, data: { senderId: null } });
    await releaseHeld(tx, userId, now, (t) => [supportOpened(t)]);
    await tx.supportThread.updateMany({ where: { claimedBy: userId }, data: { claimedBy: null } });
    await endMemberships(tx, { userId }, 'deleted', now);
    const first = await tx.purgedUser.createMany({ data: [{ userId }], skipDuplicates: true });
    if (first.count === 0) return;
    for (const { def, data } of events) {
      await enqueue(tx, def, { subject: userId, aggregateVersion: 1, data });
    }
  },
});

import { enqueue } from '@serenite/service-kit';
import { GroupsUserPurged } from '@serenite/contracts';
import type { UserDataPurge } from '../application/ports.js';
import { endMemberships } from './membership-ending.js';
import type { Tx } from './prisma.js';
import { lockUser } from './user-lock.js';

// Runs inside the consumer's transaction; kit rows hold replayed bodies and full envelopes.
export const createUserPurge = (tx: Tx): UserDataPurge => ({
  async purge(userId, now, events) {
    await lockUser(tx, userId);
    await tx.userDirectory.deleteMany({ where: { userId } });
    await tx.$executeRawUnsafe('delete from kit.idempotency_key where user_id = $1', userId);
    // The purged event itself stays (R18).
    await tx.$executeRawUnsafe(
      'delete from kit.outbox_event where subject = $1 and type <> $2',
      userId,
      GroupsUserPurged.type,
    );
    await endMemberships(tx, { userId }, 'deleted', now);
    const first = await tx.purgedUser.createMany({ data: [{ userId }], skipDuplicates: true });
    if (first.count === 0) return;
    for (const { def, data } of events) {
      await enqueue(tx, def, { subject: userId, aggregateVersion: 1, data });
    }
  },
});

import { enqueue } from '@serenite/service-kit';
import type { UserDataPurge } from '../application/ports.js';
import type { Tx } from './prisma.js';
import { lockUser } from './user-lock.js';

// Runs in the consumer's transaction; kit rows hold replayed bodies and envelopes.
export const createUserPurge = (tx: Tx): UserDataPurge => ({
  async purge(userId, events) {
    await lockUser(tx, userId);
    await tx.assessment.deleteMany({ where: { userId } });
    await tx.assessmentDraft.deleteMany({ where: { userId } });
    await tx.calibrationConsent.deleteMany({ where: { userId } });
    await tx.researchConsent.deleteMany({ where: { userId } });
    await tx.$executeRawUnsafe('delete from kit.idempotency_key where user_id = $1', userId);
    // The earlier purged row stays: it blocks a second deletion event from re-emitting.
    await tx.$executeRawUnsafe(
      "delete from kit.outbox_event where subject = $1 and type <> 'profile.user.purged.v1'",
      userId,
    );
    const [{ n }] = await tx.$queryRawUnsafe<[{ n: bigint }]>(
      "select count(*) as n from kit.outbox_event where subject = $1 and type = 'profile.user.purged.v1'",
      userId,
    );
    if (n > 0n) return;
    for (const { def, data } of events) {
      await enqueue(tx, def, { subject: userId, aggregateVersion: 1, data });
    }
  },
});

import { enqueue } from '@serenite/service-kit';
import type { UserDataPurge } from '../application/ports.js';
import type { Tx } from './prisma.js';
import { lockUser } from './user-lock.js';

// Runs inside the consumer's transaction; kit rows hold replayed bodies and full envelopes; unpublished ones go too so none outlives the user.
export const createUserPurge = (tx: Tx): UserDataPurge => ({
  async purge(userId, events) {
    await lockUser(tx, userId);
    await tx.assessment.deleteMany({ where: { userId } });
    await tx.assessmentDraft.deleteMany({ where: { userId } });
    await tx.calibrationConsent.deleteMany({ where: { userId } });
    await tx.$executeRawUnsafe('delete from kit.idempotency_key where user_id = $1', userId);
    await tx.$executeRawUnsafe('delete from kit.outbox_event where subject = $1', userId);
    for (const { def, data } of events) {
      await enqueue(tx, def, { subject: userId, aggregateVersion: 1, data });
    }
  },
});

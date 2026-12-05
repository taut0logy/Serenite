import {
  AlreadySubmittedError,
  DraftConflictError,
  type DraftStore,
} from '../application/ports.js';
import type { Db } from './prisma.js';
import { lockUser } from './user-lock.js';

export const createDraftStore = (db: Db): DraftStore => ({
  get: (userId) => db.assessmentDraft.findUnique({ where: { userId } }),
  put: (userId, { sittingId, expectedVersion, blob }, now) =>
    db.$transaction(async (tx) => {
      await lockUser(tx, userId);
      const done = await tx.assessment.findUnique({
        where: { userId_sittingId: { userId, sittingId } },
        select: { id: true },
      });
      if (done) throw new AlreadySubmittedError();
      const current = await tx.assessmentDraft.findUnique({ where: { userId } });
      if ((current?.version ?? 0) !== expectedVersion) throw new DraftConflictError();
      if (current && current.sittingId !== sittingId) throw new DraftConflictError();
      const version = expectedVersion + 1;
      await tx.assessmentDraft.upsert({
        where: { userId },
        create: { userId, sittingId, version, blob, updatedAt: now },
        update: { version, blob, updatedAt: now },
      });
      return version;
    }),
  async delete(userId) {
    await db.assessmentDraft.deleteMany({ where: { userId } });
  },
});

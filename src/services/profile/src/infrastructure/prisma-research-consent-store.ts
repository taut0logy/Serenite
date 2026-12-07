import { enqueue } from '@serenite/service-kit';
import type { ResearchConsentStore } from '../application/ports.js';
import type { Db } from './prisma.js';
import { lockUser } from './user-lock.js';

export const createResearchConsentStore = (db: Db): ResearchConsentStore => ({
  async get(userId) {
    const row = await db.researchConsent.findUnique({ where: { userId } });
    return { consented: row?.consented ?? false, changedAt: row?.changedAt ?? null };
  },
  set: (userId, consented, now, event) =>
    db.$transaction(async (tx) => {
      await lockUser(tx, userId);
      const row = await tx.researchConsent.findUnique({ where: { userId } });
      if ((row?.consented ?? false) === consented) {
        return { consented, changedAt: row?.changedAt ?? null };
      }
      const version = (row?.version ?? 0) + 1;
      await tx.researchConsent.upsert({
        where: { userId },
        create: { userId, consented, version, changedAt: now },
        update: { consented, version, changedAt: now },
      });
      await enqueue(tx, event.def, {
        subject: userId,
        aggregateVersion: version,
        data: event.data,
      });
      return { consented, changedAt: now };
    }),
});

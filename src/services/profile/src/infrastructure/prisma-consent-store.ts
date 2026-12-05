import { enqueue } from '@serenite/service-kit';
import type { ConsentStore } from '../application/ports.js';
import type { Db } from './prisma.js';
import { lockUser } from './user-lock.js';

export const createConsentStore = (db: Db): ConsentStore => ({
  async get(userId) {
    const row = await db.calibrationConsent.findUnique({ where: { userId } });
    return { consented: row?.consented ?? false, changedAt: row?.changedAt ?? null };
  },
  set: (userId, consented, now, event) =>
    db.$transaction(async (tx) => {
      await lockUser(tx, userId);
      const row = await tx.calibrationConsent.findUnique({ where: { userId } });
      if ((row?.consented ?? false) === consented) {
        return { consented, changedAt: row?.changedAt ?? null };
      }
      const version = (row?.version ?? 0) + 1;
      await tx.calibrationConsent.upsert({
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

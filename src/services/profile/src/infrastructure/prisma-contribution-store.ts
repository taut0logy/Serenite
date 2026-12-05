import type { ContributionStore } from '../application/ports.js';
import type { Db } from './prisma.js';

export const createContributionStore = (db: Db): ContributionStore => ({
  // A key already used stores nothing, so a reused key cannot merge data into an earlier set.
  add: (c) =>
    db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        `select pg_advisory_xact_lock(hashtextextended('calibration:' || $1, 0))`,
        c.respondentKey,
      );
      if (await tx.calibrationResponse.count({ where: { respondentKey: c.respondentKey } })) {
        return 0;
      }
      const { count } = await tx.calibrationResponse.createMany({
        data: c.rows.map((r) => ({
          respondentKey: c.respondentKey,
          itemId: r.itemId,
          value: r.value,
          position: r.position,
          responseTimeMs: r.responseTimeMs,
          parameterSetId: c.parameterSetId,
          contributedOn: c.contributedOn,
        })),
      });
      return count;
    }),
});

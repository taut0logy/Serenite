import type { ContributionStore } from '../application/ports.js';
import type { Db } from './prisma.js';

export const createContributionStore = (db: Db): ContributionStore => ({
  async add(c) {
    const { count } = await db.calibrationResponse.createMany({
      data: c.rows.map((r) => ({
        respondentKey: c.respondentKey,
        itemId: r.itemId,
        value: r.value,
        position: r.position,
        responseTimeMs: r.responseTimeMs,
        parameterSetId: c.parameterSetId,
        contributedOn: c.contributedOn,
      })),
      skipDuplicates: true,
    });
    return count;
  },
});

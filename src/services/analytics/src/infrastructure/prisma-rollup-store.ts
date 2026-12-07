import type { RollupFamily, RollupStore } from '../application/ports.js';
import type { Db } from './prisma.js';
import { activity } from './rollup-sql/activity.js';
import { adherence } from './rollup-sql/adherence.js';
import { attendance } from './rollup-sql/attendance.js';
import { groups } from './rollup-sql/groups.js';
import { retention } from './rollup-sql/retention.js';

const FAMILIES: Record<RollupFamily, { metrics: string[]; sql: string }> = {
  activity,
  adherence,
  groups,
  attendance,
  retention,
};

export const createRollupStore = (db: Db): RollupStore => ({
  pruneOutbox: () =>
    db
      .$executeRawUnsafe('delete from kit.outbox_event where published_at is not null')
      .then(() => undefined),
  recompute: (family, from, to) => {
    const { metrics, sql } = FAMILIES[family];
    const names = metrics.map((m) => `'${m}'`).join(', ');
    return db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        `delete from daily_metric where metric in (${names}) and day between $1::date and $2::date`,
        from,
        to,
      );
      await tx.$executeRawUnsafe(sql, from, to);
    });
  },
});

import type { JoinTokenDeps, JoinTokenLog, ParticipationSource } from '../application/ports.js';
import { inTx, type Db, type Tx } from './prisma.js';
import { lockUser } from './user-lock.js';

const WINDOW_MS = 10 * 60_000;

// Until meet reports attendance, a recent token for an overlapping session counts as being in it.
export const createTokenLog = (db: Db | Tx): JoinTokenLog & ParticipationSource => ({
  record: async (entry) => void (await db.joinToken.create({ data: entry })),
  activeElsewhere: async (userId, o, now) =>
    (await db.joinToken.count({
      where: {
        userId,
        issuedAt: { gt: new Date(now.getTime() - WINDOW_MS) },
        occurrenceId: { not: o.id },
        occurrence: { startsAt: { lt: o.endsAt }, endsAt: { gt: o.startsAt } },
      },
    })) > 0,
});

export const createTokenIssuing =
  (db: Db | Tx): JoinTokenDeps['issuing'] =>
  (userId, fn) =>
    inTx(db, async (tx) => {
      await lockUser(tx, userId);
      return fn(createTokenLog(tx));
    });

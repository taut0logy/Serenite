import type { JoinTokenDeps, JoinTokenLog } from '../application/ports.js';
import { createAttendanceParticipation } from './attendance-participation.js';
import { inTx, type Db, type Tx } from './prisma.js';
import { lockUser } from './user-lock.js';

export const createTokenLog = (db: Db | Tx): JoinTokenLog => ({
  record: async (entry) => void (await db.joinToken.create({ data: entry })),
  pruneBefore: async (cutoff) =>
    void (await db.joinToken.deleteMany({ where: { issuedAt: { lt: cutoff } } })),
});

export const createTokenIssuing =
  (db: Db | Tx): JoinTokenDeps['issuing'] =>
  (userId, fn) =>
    inTx(db, async (tx) => {
      await lockUser(tx, userId);
      return fn({ ...createTokenLog(tx), ...createAttendanceParticipation(tx) });
    });

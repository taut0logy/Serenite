import type { JtiLedger } from '../application/ports.js';
import type { Db, Tx } from './prisma.js';

const KEEP_PAST_EXPIRY_MS = 60_000;

export const createJtiLedger = (db: Db | Tx): JtiLedger => ({
  async consume(jti, expiresAt) {
    const { count } = await db.usedJoinToken.createMany({
      data: [{ jti, expiresAt }],
      skipDuplicates: true,
    });
    return count === 1;
  },
  async release(jti) {
    await db.usedJoinToken.deleteMany({ where: { jti } });
  },
  async prune(now) {
    const { count } = await db.usedJoinToken.deleteMany({
      where: { expiresAt: { lt: new Date(now.getTime() - KEEP_PAST_EXPIRY_MS) } },
    });
    return count;
  },
});

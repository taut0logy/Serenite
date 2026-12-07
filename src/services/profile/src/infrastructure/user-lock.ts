import type { Tx } from './prisma.js';

export const lockUser = (tx: Tx, userId: string): Promise<number> =>
  tx.$executeRawUnsafe(
    `select pg_advisory_xact_lock(hashtextextended('profile:' || $1, 0))`,
    userId,
  );

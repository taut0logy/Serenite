import type { Tx } from './prisma.js';

const lock = (tx: Tx, key: string): Promise<number> =>
  tx.$executeRawUnsafe(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, key);

// User rows are written by several consumers and the purge; the lock keeps them in order.
export const lockUser = (tx: Tx, userId: string): Promise<number> => lock(tx, `matcher:${userId}`);

export const lockGroup = (tx: Tx, groupId: string): Promise<number> =>
  lock(tx, `matcher:group:${groupId}`);

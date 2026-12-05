import type { Tx } from './prisma.js';

// One lock per user serialises directory writes and purge; taken before any group row lock.
export const lockUser = (tx: Tx, userId: string): Promise<number> =>
  tx.$executeRawUnsafe(
    `select pg_advisory_xact_lock(hashtextextended('groups:' || $1, 0))`,
    userId,
  );

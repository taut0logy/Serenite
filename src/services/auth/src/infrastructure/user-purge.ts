import type { UserPurge } from '../application/ports.js';
import type { Db } from './prisma.js';

export const createUserPurge = (db: Db): UserPurge => ({
  deleteUnverified: (createdBefore, limit, onDeleted) =>
    db.$transaction(async (tx) => {
      const rows = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        `delete from "user" where id in (
           select id from "user" where email_verified = false and created_at < $1
           order by created_at limit $2 for update skip locked
         ) returning id`,
        createdBefore,
        limit,
      );
      for (const { id } of rows) await onDeleted(id);
      return rows.length;
    }),
});

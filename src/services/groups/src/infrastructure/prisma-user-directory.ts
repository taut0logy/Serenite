import { GroupsUserPurged } from '@serenite/contracts';
import type { UserDirectory } from '../application/ports.js';
import { inTx, type Db, type Tx } from './prisma.js';
import { lockUser } from './user-lock.js';

export const createUserDirectory = (db: Db | Tx): UserDirectory => ({
  apply: (u) =>
    inTx(db, async (tx) => {
      await lockUser(tx, u.userId);
      // A late event for a purged user must not bring the row back.
      const purged = await tx.$queryRawUnsafe<unknown[]>(
        'select 1 from kit.outbox_event where subject = $1 and type = $2',
        u.userId,
        GroupsUserPurged.type,
      );
      if (purged.length > 0) return { lostFacilitator: false };
      const cur = await tx.userDirectory.findUnique({ where: { userId: u.userId } });
      const name = u.name && (!cur || u.name.version > Number(cur.nameVersion)) ? u.name : null;
      const roles =
        u.roles && (!cur || u.roles.version > Number(cur.rolesVersion)) ? u.roles : null;
      if (!cur) {
        await tx.userDirectory.create({
          data: {
            userId: u.userId,
            name: name?.value ?? '',
            nameVersion: name?.version ?? 0,
            roles: roles?.value ?? [],
            rolesVersion: roles?.version ?? 0,
          },
        });
      } else if (name || roles) {
        await tx.userDirectory.update({
          where: { userId: u.userId },
          data: {
            ...(name && { name: name.value, nameVersion: name.version }),
            ...(roles && { roles: roles.value, rolesVersion: roles.version }),
          },
        });
      }
      return {
        lostFacilitator:
          !!roles && !!cur?.roles.includes('facilitator') && !roles.value.includes('facilitator'),
      };
    }),
  name: async (userId) =>
    (await db.userDirectory.findUnique({ where: { userId }, select: { name: true } }))?.name ??
    null,
  facilitators: async () =>
    (
      await db.userDirectory.findMany({
        where: { roles: { has: 'facilitator' } },
        orderBy: [{ name: 'asc' }, { userId: 'asc' }],
        select: { userId: true, name: true },
      })
    ).map((f) => ({ userId: f.userId, name: f.name })),
});

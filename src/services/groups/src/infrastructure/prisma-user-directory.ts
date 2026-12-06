import type { UserDirectory } from '../application/ports.js';
import { inTx, type Db, type Tx } from './prisma.js';
import { lockUser } from './user-lock.js';

export const createUserDirectory = (db: Db | Tx): UserDirectory => ({
  apply: (u) =>
    inTx(db, async (tx) => {
      await lockUser(tx, u.userId);
      // A late event for a purged user must not bring the row back.
      if (await tx.purgedUser.findUnique({ where: { userId: u.userId } })) {
        return { lostFacilitator: false, lostStaff: false };
      }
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
      const lost = (role: (r: string[]) => boolean) =>
        !!roles && !!cur && role(cur.roles) && !role(roles.value);
      return {
        lostFacilitator: lost((r) => r.includes('facilitator')),
        lostStaff: lost((r) => r.includes('responder') || r.includes('admin')),
      };
    }),
  name: async (userId) =>
    (await db.userDirectory.findUnique({ where: { userId }, select: { name: true } }))?.name ??
    null,
  names: async (userIds) =>
    new Map(
      (
        await db.userDirectory.findMany({
          where: { userId: { in: userIds } },
          select: { userId: true, name: true },
        })
      ).map((u) => [u.userId, u.name]),
    ),
  facilitators: async () =>
    (
      await db.userDirectory.findMany({
        where: { roles: { has: 'facilitator' } },
        orderBy: [{ name: 'asc' }, { userId: 'asc' }],
        select: { userId: true, name: true },
      })
    ).map((f) => ({ userId: f.userId, name: f.name })),
});

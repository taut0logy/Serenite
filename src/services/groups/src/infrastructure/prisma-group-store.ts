import { enqueue } from '@serenite/service-kit';
import {
  CapacityBelowMembersError,
  GroupError,
  VersionConflictError,
  type Group,
  type GroupStore,
  type PendingEvent,
} from '../application/ports.js';
import { Prisma, type SupportGroup } from '../generated/prisma/client.js';
import type { Schedule } from '../domain/recurrence.js';
import { cancelUnstarted, scheduleJson } from './occurrence-rows.js';
import { endMemberships } from './membership-ending.js';
import { inTx, type Db, type Tx } from './prisma.js';
import { lockUser } from './user-lock.js';

const toGroup = (r: SupportGroup): Group => ({
  id: r.id,
  name: r.name,
  description: r.description,
  tags: r.tags,
  seed: r.seed as Record<string, number>,
  minBand: r.minBand,
  maxBand: r.maxBand,
  capacity: r.capacity,
  waitlist: r.waitlist,
  facilitatorId: r.facilitatorId,
  facilitatorMissingSince: r.facilitatorMissingSince,
  status: r.status,
  schedule: r.schedule as Schedule | null,
  ruleVersion: r.ruleVersion,
  effectiveFrom: r.effectiveFrom,
  version: r.version,
});

const emit = async (tx: Tx, id: string, version: number, events: PendingEvent[]) => {
  for (const { def, data } of events) {
    await enqueue(tx, def, { subject: id, aggregateVersion: version, data });
  }
};

export async function lockActive(tx: Tx, id: string): Promise<Group | null> {
  const rows = await tx.$queryRawUnsafe<unknown[]>(
    "select 1 from support_group where id = $1::uuid and status = 'active' for update",
    id,
  );
  return rows.length > 0
    ? toGroup(await tx.supportGroup.findUniqueOrThrow({ where: { id } }))
    : null;
}

export const createGroupStore = (db: Db | Tx): GroupStore => ({
  create: (g, events) =>
    inTx(db, async (tx) => {
      await tx.supportGroup.create({ data: { ...g, schedule: scheduleJson(g.schedule) } });
      await emit(tx, g.id, g.version, events);
    }),
  update: (id, expectedVersion, patch, events) =>
    inTx(db, async (tx) => {
      if (patch.facilitatorId) {
        await lockUser(tx, patch.facilitatorId);
        const roles = await tx.userDirectory.findUnique({
          where: { userId: patch.facilitatorId },
          select: { roles: true },
        });
        if (!roles?.roles.includes('facilitator')) throw new GroupError('group.not_a_facilitator');
        const member = { groupId: id, userId: patch.facilitatorId, leftAt: null };
        if (await tx.membership.count({ where: member })) {
          throw new GroupError('group.facilitator_is_member');
        }
      }
      const group = await lockActive(tx, id);
      if (!group) throw new GroupError('group.not_found');
      if (group.version !== expectedVersion) throw new VersionConflictError();
      if (patch.capacity !== undefined) {
        const members = await tx.membership.count({ where: { groupId: id, leftAt: null } });
        if (patch.capacity < members) throw new CapacityBelowMembersError();
      }
      await tx.supportGroup.update({
        where: { id },
        data: { ...patch, version: expectedVersion + 1 },
      });
      await emit(tx, id, expectedVersion + 1, events);
    }),
  archive: (id, now, events) =>
    inTx(db, async (tx) => {
      // Deliberately read before any lock: users must be locked before the group.
      // Members' user locks come first (sorted), then the group, as in join.
      const members = await tx.membership.findMany({
        where: { groupId: id, leftAt: null },
        select: { userId: true },
      });
      for (const { userId } of members.toSorted((a, b) =>
        a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0,
      )) {
        await lockUser(tx, userId);
      }
      const group = await lockActive(tx, id);
      if (!group) return false;
      await endMemberships(tx, { groupId: id }, 'group_archived', now);
      await tx.supportGroup.update({
        where: { id },
        data: { status: 'archived', version: group.version + 1 },
      });
      await emit(tx, id, group.version + 1, events(group));
      await cancelUnstarted(tx, id, now);
      return true;
    }),
  get: async (id) => {
    const row = await db.supportGroup.findUnique({ where: { id } });
    return row && toGroup(row);
  },
  page: async (limit, cursor, ids) =>
    (
      await db.supportGroup.findMany({
        where: {
          status: 'active',
          ...(ids && { id: { in: ids } }),
          ...(cursor && {
            OR: [{ name: { gt: cursor.name } }, { name: cursor.name, id: { gt: cursor.id } }],
          }),
        },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        take: limit,
      })
    ).map(toGroup),
  scheduled: async (id) =>
    (
      await db.supportGroup.findMany({
        where: { status: 'active', schedule: { not: Prisma.DbNull }, ...(id && { id }) },
      })
    ).map(toGroup),
  ledBy: async (facilitatorId) =>
    (await db.supportGroup.findMany({ where: { facilitatorId, status: 'active' } })).map(toGroup),
});

import { enqueue } from '@serenite/service-kit';
import {
  GroupError,
  VersionConflictError,
  type Group,
  type GroupStore,
  type PendingEvent,
} from '../application/ports.js';
import type { SupportGroup } from '../generated/prisma/client.js';
import { inTx, type Db, type Tx } from './prisma.js';

const toGroup = (r: SupportGroup): Group => ({
  id: r.id,
  name: r.name,
  description: r.description,
  tags: r.tags,
  seed: r.seed as Record<string, number>,
  minBand: r.minBand,
  maxBand: r.maxBand,
  capacity: r.capacity,
  facilitatorId: r.facilitatorId,
  facilitatorMissingSince: r.facilitatorMissingSince,
  status: r.status,
  version: r.version,
});

const emit = async (tx: Tx, id: string, version: number, events: PendingEvent[]) => {
  for (const { def, data } of events) {
    await enqueue(tx, def, { subject: id, aggregateVersion: version, data });
  }
};

// Locks the row of an active group and returns its version.
async function lockActive(tx: Tx, id: string): Promise<number | null> {
  const rows = await tx.$queryRawUnsafe<Array<{ version: number }>>(
    "select version from support_group where id = $1::uuid and status = 'active' for update",
    id,
  );
  return rows[0]?.version ?? null;
}

export const createGroupStore = (db: Db | Tx): GroupStore => ({
  create: (g, events) =>
    inTx(db, async (tx) => {
      await tx.supportGroup.create({
        data: g,
      });
      await emit(tx, g.id, g.version, events);
    }),
  update: (id, expectedVersion, patch, events) =>
    inTx(db, async (tx) => {
      const version = await lockActive(tx, id);
      if (version === null) throw new GroupError('group.not_found');
      if (version !== expectedVersion) throw new VersionConflictError();
      await tx.supportGroup.update({ where: { id }, data: { ...patch, version: version + 1 } });
      await emit(tx, id, version + 1, events);
    }),
  archive: (id, events) =>
    inTx(db, async (tx) => {
      const version = await lockActive(tx, id);
      if (version === null) return false;
      await tx.supportGroup.update({
        where: { id },
        data: { status: 'archived', version: version + 1 },
      });
      await emit(tx, id, version + 1, events);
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
  ledBy: async (facilitatorId) =>
    (await db.supportGroup.findMany({ where: { facilitatorId, status: 'active' } })).map(toGroup),
});

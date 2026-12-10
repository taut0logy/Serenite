import {
  GroupError,
  VersionConflictError,
  type MeetingProjection,
  type OccurrenceStore,
} from '../application/ports.js';
import { occurrenceCancelled, occurrenceRescheduled } from '../application/occurrence-events.js';
import {
  cancelUnstarted,
  emit,
  insertRows,
  scheduleJson,
  toOccurrence,
} from './occurrence-rows.js';
import { emitAll } from './emit-events.js';
import { inTx, type Db, type Tx } from './prisma.js';
import { lockActive } from './prisma-group-store.js';

export const createOccurrenceStore = (db: Db | Tx): OccurrenceStore & MeetingProjection => ({
  get: async (id) => {
    const row = await db.occurrence.findUnique({ where: { id } });
    return row && toOccurrence(row);
  },
  upcoming: async (groupId, now, limit, after) =>
    (
      await db.occurrence.findMany({
        where: {
          groupId,
          endsAt: { gt: now },
          ...(after && {
            OR: [
              { startsAt: { gt: after.startsAt } },
              { startsAt: after.startsAt, id: { gt: after.id } },
            ],
          }),
        },
        orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
        take: limit,
      })
    ).map(toOccurrence),
  next: async (groupIds, now) => {
    const rows = await db.occurrence.findMany({
      where: { groupId: { in: groupIds }, status: 'scheduled', endsAt: { gt: now } },
      orderBy: [{ groupId: 'asc' }, { startsAt: 'asc' }],
      distinct: ['groupId'],
    });
    return new Map(rows.map((r) => [r.groupId, toOccurrence(r)]));
  },
  insertNew: (groupId, ruleVersion, rows) =>
    inTx(db, async (tx) => {
      const group = await lockActive(tx, groupId);
      if (group?.ruleVersion === ruleVersion) await insertRows(tx, rows);
    }),
  replaceSeries: (c) =>
    inTx(db, async (tx) => {
      const group = await lockActive(tx, c.groupId);
      if (!group) throw new GroupError('group.not_found');
      if (group.ruleVersion !== c.expectedRuleVersion) throw new VersionConflictError();
      await cancelUnstarted(tx, c.groupId, c.now, c.effectiveFrom);
      await tx.supportGroup.update({
        where: { id: c.groupId },
        data: {
          schedule: scheduleJson(c.schedule),
          ruleVersion: c.expectedRuleVersion + 1,
          effectiveFrom: c.effectiveFrom,
        },
      });
      await insertRows(tx, c.rows);
      await emitAll(tx, c.groupId, c.events);
    }),
  reschedule: (id, expectedVersion, startsAt, endsAt, events) =>
    inTx(db, async (tx) => {
      const [row] = await tx.occurrence.updateManyAndReturn({
        where: { id, version: expectedVersion },
        data: { startsAt, endsAt, version: { increment: 1 } },
      });
      if (!row) throw new VersionConflictError();
      await emit(tx, [toOccurrence(row)], occurrenceRescheduled);
      await emitAll(tx, row.groupId, events);
      return toOccurrence(row);
    }),
  cancel: (id, expectedVersion, events) =>
    inTx(db, async (tx) => {
      const [row] = await tx.occurrence.updateManyAndReturn({
        where: { id, version: expectedVersion },
        data: { status: 'cancelled', version: { increment: 1 } },
      });
      if (!row) throw new VersionConflictError();
      await emit(tx, [toOccurrence(row)], occurrenceCancelled);
      await emitAll(tx, row.groupId, events);
      return toOccurrence(row);
    }),
  markLive: async (id, at) => {
    await db.occurrence.updateMany({ where: { id, liveAt: null }, data: { liveAt: at } });
  },
  markEnded: async (id, at, reason) => {
    await db.occurrence.updateMany({
      where: { id, endedAt: null },
      data: { endedAt: at, endReason: reason },
    });
  },
});

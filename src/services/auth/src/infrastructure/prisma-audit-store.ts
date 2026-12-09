import type { AuditStore } from '../application/ports.js';
import type { AuditEntry } from '../domain/audit.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { Db, Tx } from './prisma.js';

const row = (e: AuditEntry) => ({
  id: e.id,
  at: new Date(e.at),
  actorId: e.actorId,
  actorRole: e.actorRole,
  action: e.action,
  targetType: e.targetType,
  targetId: e.targetId,
  service: e.service,
  reason: e.reason ?? null,
  requestId: e.requestId,
});

export async function recordAudit(tx: Tx, entry: AuditEntry): Promise<void> {
  await tx.auditEntry.createMany({ data: [row(entry)], skipDuplicates: true });
}

export const createAuditStore = (db: Db): AuditStore => ({
  append: (entry) => recordAudit(db, entry),
  async list(filter, limit, after) {
    const and: Prisma.AuditEntryWhereInput[] = [];
    if (after) {
      const at = new Date(after.at);
      and.push({ OR: [{ at: { lt: at } }, { at, id: { lt: after.id } }] });
    }
    const rows = await db.auditEntry.findMany({
      where: {
        ...(filter.actor && { actorId: filter.actor }),
        ...(filter.target && { targetId: filter.target }),
        ...(filter.action && { action: filter.action }),
        ...(filter.service && { service: filter.service }),
        ...((filter.from || filter.to) && {
          at: {
            ...(filter.from && { gte: new Date(filter.from) }),
            ...(filter.to && { lte: new Date(filter.to) }),
          },
        }),
        AND: and,
      },
      orderBy: [{ at: 'desc' }, { id: 'desc' }],
      take: limit,
    });
    return rows.map((r) => ({
      id: r.id,
      at: r.at.toISOString(),
      actorId: r.actorId,
      actorRole: r.actorRole,
      action: r.action,
      targetType: r.targetType,
      targetId: r.targetId,
      service: r.service,
      ...(r.reason !== null && { reason: r.reason }),
      requestId: r.requestId,
    }));
  },
  async purgeBefore(cutoff) {
    const [{ n }] = await db.$queryRaw<
      [{ n: number }]
    >`select audit_purge(${cutoff}::timestamptz) as n`;
    return n;
  },
});

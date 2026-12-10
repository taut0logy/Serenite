import { enqueue } from '@serenite/service-kit';
import type { CrisisStore, CrisisTx, CrisisVersion } from '../application/crisis-ports.js';
import type { CrisisEntry } from '../domain/crisis-version.js';
import type { CrisisVersion as Row } from '../generated/prisma/client.js';
import type { Db, Tx } from './prisma.js';

const day = (d: Date | null): string | null => d?.toISOString().slice(0, 10) ?? null;

const view = (r: Row): CrisisVersion => ({
  id: r.id,
  entries: r.entries as unknown as CrisisEntry[],
  status: r.status,
  draftedBy: r.draftedBy,
  signedBy: r.signedBy,
  signedAt: r.signedAt,
  liveAt: r.liveAt,
  verifiedOn: day(r.verifiedOn),
  createdAt: r.createdAt,
});

const ACTIVATE_LOCK = 'crisis_activate';

const makeTx = (tx: Tx): CrisisTx => ({
  async lock(id) {
    await tx.$queryRaw`select 1 from crisis_version where id = ${id}::uuid for update`;
    const row = await tx.crisisVersion.findUnique({ where: { id } });
    return row && view(row);
  },
  async insertDraft(entries, draftedBy) {
    return view(
      await tx.crisisVersion.create({
        data: { entries: entries.map((e) => ({ ...e })), draftedBy },
      }),
    );
  },
  async markSigned(id, s) {
    await tx.crisisVersion.update({
      where: { id },
      data: {
        status: 'pending',
        signedBy: s.signedBy,
        signedAt: s.signedAt,
        liveAt: s.liveAt,
        verifiedOn: new Date(`${s.verifiedOn}T00:00:00Z`),
      },
    });
  },
  async activate(id) {
    await tx.$executeRaw`select pg_advisory_xact_lock(hashtext(${ACTIVATE_LOCK}))`;
    await tx.crisisVersion.updateMany({ where: { status: 'active' }, data: { status: 'retired' } });
    await tx.crisisVersion.update({ where: { id }, data: { status: 'active' } });
  },
  async cancel(id) {
    await tx.crisisVersion.update({ where: { id }, data: { status: 'cancelled' } });
  },
  adminsExcluding: (userId) =>
    tx.recipient.count({
      where: { roles: { has: 'admin' }, suspended: false, userId: { not: userId } },
    }),
  async isAdmin(userId) {
    return (
      (await tx.recipient.count({ where: { userId, suspended: false, roles: { has: 'admin' } } })) >
      0
    );
  },
  async emit(events) {
    for (const { def, data } of events) {
      const { targetId } = data as { targetId: string };
      await enqueue(tx, def, { subject: targetId, aggregateVersion: Date.now(), data });
    }
  },
});

export const createCrisisStore = (db: Db): CrisisStore => ({
  async active() {
    const row = await db.crisisVersion.findFirst({ where: { status: 'active' } });
    return row && view(row);
  },
  async open() {
    const rows = await db.crisisVersion.findMany({
      where: { status: { in: ['draft', 'pending'] } },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(view);
  },
  async dueIds(now) {
    const rows = await db.crisisVersion.findMany({
      where: { status: 'pending', liveAt: { lte: now } },
      orderBy: { liveAt: 'asc' },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  },
  tx: (work) => db.$transaction((tx) => work(makeTx(tx))),
});

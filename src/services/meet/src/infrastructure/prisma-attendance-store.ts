import { newEventId, AttendanceRecorded, MeetUserPurged } from '@serenite/contracts';
import { enqueue } from '@serenite/service-kit';
import {
  MeetError,
  type AttendanceStore,
  type LeftReason,
  type Role,
} from '../application/ports.js';
import { enqueueAll } from './prisma-meeting-store.js';
import { inTx, type Db, type Tx } from './prisma.js';

interface Closed {
  id: string;
  occurrence_id: string;
  group_id: string;
  user_id: string;
  role: Role;
  joined_at: Date;
}

// Per-user counter kept on the attendance rows, so it never depends on outbox retention.
const nextVersion = async (tx: Tx, userId: string, at: Date, rowId: string): Promise<number> => {
  await tx.$executeRawUnsafe('select pg_advisory_xact_lock(hashtext($1))', `attendance:${userId}`);
  const top = await tx.attendance.aggregate({ where: { userId }, _max: { eventVersion: true } });
  const next = Math.max(Number(top._max.eventVersion ?? 0) + 1, at.getTime());
  await tx.attendance.update({ where: { id: rowId }, data: { eventVersion: next } });
  return next;
};

const record = async (tx: Tx, c: Closed, at: Date) =>
  enqueue(tx, AttendanceRecorded, {
    subject: c.user_id,
    aggregateVersion: await nextVersion(tx, c.user_id, at, c.id),
    data: {
      attendanceId: c.id,
      occurrenceId: c.occurrence_id,
      groupId: c.group_id,
      userId: c.user_id,
      role: c.role,
      joinedAt: c.joined_at.toISOString(),
      leftAt: at.toISOString(),
    },
  });

// The guard on left_at makes a second close a no-op, so each row closes once.
async function closeRows(
  tx: Tx,
  at: Date,
  reason: LeftReason,
  id: string | null,
  userId: string | null = null,
): Promise<number> {
  const rows = await tx.$queryRawUnsafe<Closed[]>(
    `update attendance a set left_at = $1, left_reason = $2::left_reason
     from meeting m where m.occurrence_id = a.occurrence_id and a.left_at is null
       and ($3::uuid is null or a.id = $3::uuid) and ($4::text is null or a.user_id = $4)
     returning a.id, a.occurrence_id, m.group_id, a.user_id, a.role::text as role, a.joined_at`,
    at,
    reason,
    id,
    userId,
  );
  for (const row of rows) await record(tx, row, at);
  return rows.length;
}

const uniqueToMeetError = (err: unknown): never => {
  const code = (err as { code?: unknown } | null)?.code;
  throw code === 'P2002' ? new MeetError('meet.already_in_meeting') : err;
};

export const createAttendanceStore = (db: Db | Tx): AttendanceStore => ({
  open: (a, at, events) =>
    inTx(db, async (tx) => {
      const id = newEventId();
      await tx.attendance.create({
        data: {
          id,
          occurrenceId: a.occurrenceId,
          userId: a.userId,
          role: a.role,
          joinedAt: at,
        },
      });
      await enqueue(tx, AttendanceRecorded, {
        subject: a.userId,
        aggregateVersion: await nextVersion(tx, a.userId, at, id),
        data: {
          attendanceId: id,
          occurrenceId: a.occurrenceId,
          groupId: a.groupId,
          userId: a.userId,
          role: a.role,
          joinedAt: at.toISOString(),
          leftAt: null,
        },
      });
      await enqueueAll(tx, events);
      return id;
    }).catch(uniqueToMeetError),
  close: (id, at, reason, events) =>
    inTx(db, async (tx) => {
      const closed = (await closeRows(tx, at, reason, id)) === 1;
      if (closed) await enqueueAll(tx, events);
      return closed;
    }),
  async lastReason(userId, occurrenceId) {
    const last = await db.attendance.findFirst({
      where: { userId, occurrenceId },
      orderBy: { joinedAt: 'desc' },
    });
    return last ? last.leftReason : 'none';
  },
  closeOpenOf: (userId, at, reason) => inTx(db, (tx) => closeRows(tx, at, reason, null, userId)),
  async revoke(userId, groupId, reason, at) {
    await db.revocation.create({ data: { userId, groupId, reason, revokedAt: at } });
  },
  async isBlocked(userId, groupId, since) {
    const hit = await db.revocation.findFirst({
      where: {
        userId,
        OR: [{ groupId: null }, { groupId }],
        ...(since ? { revokedAt: { gte: since } } : {}),
      },
    });
    return hit !== null;
  },
  async clearBlock(userId, before) {
    await db.revocation.deleteMany({ where: { userId, revokedAt: { lt: before } } });
  },
  async isPurged(userId) {
    return (await db.purgedUser.findUnique({ where: { userId } })) !== null;
  },
  closeAllOpen: (at, reason, events) =>
    inTx(db, async (tx) => {
      const n = await closeRows(tx, at, reason, null);
      if (n > 0) await enqueueAll(tx, events);
      return n;
    }),
  purge: (userId, events) =>
    inTx(db, async (tx) => {
      await tx.attendance.deleteMany({ where: { userId } });
      await tx.revocation.deleteMany({ where: { userId } });
      await tx.$executeRawUnsafe('delete from kit.idempotency_key where user_id = $1', userId);
      await tx.$executeRawUnsafe(
        'delete from kit.outbox_event where subject = $1 and type <> $2',
        userId,
        MeetUserPurged.type,
      );
      const first = await tx.purgedUser.createMany({ data: [{ userId }], skipDuplicates: true });
      if (first.count === 0) return;
      for (const e of events)
        await enqueue(tx, e.def, { subject: userId, aggregateVersion: 1, data: e.data as never });
    }),
});

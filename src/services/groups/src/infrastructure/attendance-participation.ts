import type { AttendanceProjection, ParticipationSource } from '../application/ports.js';
import type { Db, Tx } from './prisma.js';

export const createAttendanceParticipation = (
  db: Db | Tx,
): AttendanceProjection & ParticipationSource => ({
  upsert: async (a) => {
    await db.$executeRawUnsafe(
      `insert into attendance_view (attendance_id, user_id, occurrence_id, joined_at, left_at)
       select $1, $2, $3::uuid, $4, $5
       where not exists (select 1 from purged_user where user_id = $2)
       on conflict (attendance_id) do update
         set left_at = coalesce(attendance_view.left_at, excluded.left_at)`,
      a.attendanceId,
      a.userId,
      a.occurrenceId,
      a.joinedAt,
      a.leftAt,
    );
  },
  activeElsewhere: async (userId, o, now) => {
    const open = await db.attendanceView.findMany({
      where: { userId, leftAt: null, occurrenceId: { not: o.id } },
      select: { occurrenceId: true },
    });
    if (open.length === 0) return false;
    return (
      (await db.occurrence.count({
        where: {
          id: { in: open.map((a) => a.occurrenceId) },
          startsAt: { lt: o.endsAt },
          endsAt: { gt: new Date(Math.max(o.startsAt.getTime(), now.getTime())) },
        },
      })) > 0
    );
  },
});

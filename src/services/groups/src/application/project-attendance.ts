import type { AttendanceProjection } from './ports.js';

export const projectAttendance = (
  deps: { attendance: AttendanceProjection },
  e: {
    attendanceId: string;
    userId: string;
    occurrenceId: string;
    joinedAt: string;
    leftAt: string | null;
  },
) =>
  deps.attendance.upsert({
    attendanceId: e.attendanceId,
    userId: e.userId,
    occurrenceId: e.occurrenceId,
    joinedAt: new Date(e.joinedAt),
    leftAt: e.leftAt ? new Date(e.leftAt) : null,
  });

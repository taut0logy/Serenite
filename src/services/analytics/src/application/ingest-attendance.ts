import type { AttendanceRecorded } from '@serenite/contracts';
import { utcDay } from '../domain/days.js';
import type { Deps, Event } from './ports.js';

export const ingestAttendance = async (
  { store, pseudo }: Deps,
  e: Event<typeof AttendanceRecorded>,
) => {
  const pid = pseudo.user(e.data.userId);
  if (await store.isPurged(pid)) return;
  await store.attendance({
    pid,
    occurrenceId: e.data.occurrenceId,
    groupId: e.data.groupId,
    role: e.data.role,
    day: utcDay(e.data.joinedAt),
  });
};

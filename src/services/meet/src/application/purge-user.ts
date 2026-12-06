import { MeetUserPurged } from '@serenite/contracts';
import type { AttendanceStore } from './ports.js';

export const purgeUser = (deps: { attendance: AttendanceStore }, userId: string): Promise<void> =>
  deps.attendance.purge(userId, [
    { def: MeetUserPurged as never, subject: userId, aggregateVersion: 1, data: { userId } },
  ]);

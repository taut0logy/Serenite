import type { MeetDeps } from './deps.js';

export const reconcileOnBoot = (deps: Pick<MeetDeps, 'attendance'>, now: Date): Promise<number> =>
  deps.attendance.closeAllOpen(now, 'restart', []);

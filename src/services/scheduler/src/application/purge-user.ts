import { SchedulerUserPurged } from '@serenite/contracts';
import { pending, type JobStore } from './ports.js';

export const purgeUser = (deps: { store: JobStore }, userId: string): Promise<void> =>
  deps.store.deleteUser(userId, [
    pending(SchedulerUserPurged, { subject: userId, aggregateVersion: 1, data: { userId } }),
  ]);

import { NotifyUserPurged } from '@serenite/contracts';
import { pending, type UserDataPurge } from './ports.js';

export const purgeUser = (deps: { purge: UserDataPurge }, userId: string): Promise<void> =>
  deps.purge.purge(userId, [pending(NotifyUserPurged, { userId })]);

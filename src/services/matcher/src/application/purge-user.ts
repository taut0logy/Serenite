import { MatcherUserPurged } from '@serenite/contracts';
import { pending, type UserDataPurge } from './ports.js';

export const purgeUser = (purge: UserDataPurge, userId: string): Promise<void> =>
  purge.purge(userId, [pending(MatcherUserPurged, { userId })]);

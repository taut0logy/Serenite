import { AnalyticsUserPurged } from '@serenite/contracts';
import { pending, type Deps } from './ports.js';

export const purgeUser = ({ store, pseudo }: Deps, userId: string): Promise<void> =>
  store.purge(pseudo.user(userId), [
    pending(AnalyticsUserPurged, { subject: userId, aggregateVersion: 1, data: { userId } }),
  ]);

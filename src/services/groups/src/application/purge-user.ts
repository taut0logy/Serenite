import { GroupsUserPurged } from '@serenite/contracts';
import { releaseFacilitator, type ProjectDeps } from './project-user.js';
import { pending, type UserDataPurge } from './ports.js';

export async function purgeUser(
  deps: ProjectDeps & { purge: UserDataPurge },
  userId: string,
): Promise<void> {
  await deps.purge.lock(userId);
  await releaseFacilitator(deps, userId);
  await deps.purge.purge(userId, deps.clock(), [pending(GroupsUserPurged, { userId })]);
}

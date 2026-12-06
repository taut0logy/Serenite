import { groupChanged } from './group-changed.js';
import { vacancy } from './assign-facilitator.js';
import { supportOpened } from './open-thread.js';
import type { Clock, GroupStore, SupportStore, UserDirectory } from './ports.js';

export interface ProjectDeps {
  directory: UserDirectory;
  groups: GroupStore;
  support: SupportStore;
  clock: Clock;
}

export const projectName = async (
  deps: ProjectDeps,
  userId: string,
  value: string,
  version: number,
): Promise<void> => {
  await deps.directory.apply({ userId, name: { value, version } });
};

// Takes a user off every group they lead, as when their role or account goes.
export async function releaseFacilitator(deps: ProjectDeps, userId: string): Promise<void> {
  for (const group of await deps.groups.ledBy(userId)) {
    const patch = vacancy(group, deps.clock());
    await deps.groups.update(group.id, group.version, patch, [
      groupChanged({ ...group, ...patch, version: group.version + 1 }),
    ]);
  }
}

export async function projectRoles(
  deps: ProjectDeps,
  userId: string,
  value: string[],
  version: number,
): Promise<void> {
  const { lostFacilitator, lostStaff } = await deps.directory.apply({
    userId,
    roles: { value, version },
  });
  if (lostFacilitator) await releaseFacilitator(deps, userId);
  if (lostStaff) await deps.support.releaseHeldBy(userId, deps.clock(), (t) => [supportOpened(t)]);
}

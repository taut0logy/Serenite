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

export async function releaseFacilitator(deps: ProjectDeps, userId: string): Promise<void> {
  for (const group of await deps.groups.ledBy(userId)) {
    const patch = vacancy(group, deps.clock());
    await deps.groups.update(group.id, group.version, patch, [
      groupChanged({ ...group, ...patch, version: group.version + 1 }),
    ]);
  }
}

export async function projectSuspended(
  deps: ProjectDeps,
  userId: string,
  value: boolean,
  version: number,
): Promise<void> {
  await releaseLost(
    deps,
    userId,
    await deps.directory.apply({ userId, suspended: { value, version } }),
  );
}

export async function projectRoles(
  deps: ProjectDeps,
  userId: string,
  value: string[],
  version: number,
): Promise<void> {
  await releaseLost(
    deps,
    userId,
    await deps.directory.apply({ userId, roles: { value, version } }),
  );
}

async function releaseLost(
  deps: ProjectDeps,
  userId: string,
  { lostFacilitator, lostStaff }: { lostFacilitator: boolean; lostStaff: boolean },
): Promise<void> {
  if (lostFacilitator) await releaseFacilitator(deps, userId);
  if (lostStaff) await deps.support.releaseHeldBy(userId, deps.clock(), (t) => [supportOpened(t)]);
}

import { groupChanged } from './group-changed.js';
import { GroupError, type GroupDeps } from './ports.js';

export async function archiveGroup(deps: GroupDeps, id: string): Promise<void> {
  const archived = await deps.groups.archive(id, deps.clock(), (g) => [
    groupChanged({ ...g, status: 'archived', version: g.version + 1 }),
  ]);
  if (!archived) throw new GroupError('group.not_found');
}

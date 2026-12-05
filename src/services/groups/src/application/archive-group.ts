import { groupChanged } from './group-changed.js';
import { GroupError, type GroupDeps } from './ports.js';

export async function archiveGroup(deps: GroupDeps, id: string): Promise<void> {
  const group = await deps.groups.get(id);
  if (!group || group.status !== 'active') throw new GroupError('group.not_found');
  const archived = { ...group, status: 'archived' as const, version: group.version + 1 };
  if (!(await deps.groups.archive(id, [groupChanged(archived)]))) {
    throw new GroupError('group.not_found');
  }
}

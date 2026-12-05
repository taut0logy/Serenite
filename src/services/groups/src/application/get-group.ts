import { toViews, type GroupView } from './group-view.js';
import { GroupError, type GroupDeps } from './ports.js';

export async function getGroup(deps: GroupDeps, id: string): Promise<GroupView> {
  const group = await deps.groups.get(id);
  if (!group || group.status !== 'active') throw new GroupError('group.not_found');
  return (await toViews(deps.directory, [group]))[0]!;
}

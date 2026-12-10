import { displayName } from '../domain/display-name.js';
import { canManage } from './access.js';
import { GroupError, type Actor, type GroupDeps } from './ports.js';

export async function groupRoster(deps: GroupDeps, actor: Actor, groupId: string) {
  const group = await deps.groups.get(groupId);
  if (!group || group.status !== 'active' || !canManage(actor, group)) {
    throw new GroupError('group.not_found');
  }
  const rows = await deps.memberships.members(groupId);
  const names = await deps.directory.names(rows.map((m) => m.userId));
  return rows.map((m) => ({ userId: m.userId, name: displayName(names.get(m.userId) ?? null) }));
}

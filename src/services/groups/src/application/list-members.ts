import { displayName } from '../domain/display-name.js';
import { activeGroup } from './access.js';
import type { GroupDeps } from './ports.js';

export async function listMembers(deps: GroupDeps, groupId: string) {
  await activeGroup(deps, groupId);
  const rows = await deps.memberships.members(groupId);
  const names = await deps.directory.names(rows.map((m) => m.userId));
  return rows.map((m) => ({
    userId: m.userId,
    name: displayName(names.get(m.userId) ?? null),
    joinedAt: m.joinedAt.toISOString(),
  }));
}

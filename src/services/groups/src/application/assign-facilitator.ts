import { GROUP_POLICY } from '@serenite/assessment-banks';
import { requiresLead } from '@serenite/matching';
import { toViews, type GroupView } from './group-view.js';
import { applyPatch } from './update-group.js';
import { GroupError, type Group, type GroupDeps, type GroupPatch } from './ports.js';

export const vacancy = (group: Group, now: Date): GroupPatch => ({
  facilitatorId: null,
  facilitatorMissingSince: requiresLead({ maxLevel: group.maxBand }, GROUP_POLICY) ? now : null,
});

export async function assignFacilitator(
  deps: GroupDeps,
  id: string,
  userId: string | null,
  viewerId?: string,
): Promise<GroupView> {
  const group = await deps.groups.get(id);
  if (!group || group.status !== 'active') throw new GroupError('group.not_found');
  const patch =
    userId === null
      ? vacancy(group, deps.clock())
      : { facilitatorId: userId, facilitatorMissingSince: null };
  return (await toViews(deps, [await applyPatch(deps, id, group.version, patch)], viewerId))[0]!;
}

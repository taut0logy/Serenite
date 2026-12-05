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
): Promise<GroupView> {
  const group = await deps.groups.get(id);
  if (!group || group.status !== 'active') throw new GroupError('group.not_found');
  if (userId !== null && !(await deps.directory.facilitators()).some((f) => f.userId === userId)) {
    throw new GroupError('group.not_a_facilitator');
  }
  const patch =
    userId === null
      ? vacancy(group, deps.clock())
      : { facilitatorId: userId, facilitatorMissingSince: null };
  return (await toViews(deps.directory, [await applyPatch(deps, id, group.version, patch)]))[0]!;
}

import { GROUP_POLICY } from '@serenite/assessment-banks';
import { requiresLead } from '@serenite/matching';
import { adminAudit, type AuditCtx } from './admin-audit.js';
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
  ctx?: AuditCtx,
): Promise<GroupView> {
  const group = await deps.groups.get(id);
  if (!group || group.status !== 'active') throw new GroupError('group.not_found');
  const patch =
    userId === null
      ? vacancy(group, deps.clock())
      : { facilitatorId: userId, facilitatorMissingSince: null };
  const audit = ctx
    ? [
        adminAudit(ctx, deps.clock(), {
          action: 'group.facilitator.changed',
          targetType: 'group',
          targetId: id,
        }),
      ]
    : [];
  return (
    await toViews(deps, [await applyPatch(deps, id, group.version, patch, audit)], viewerId)
  )[0]!;
}

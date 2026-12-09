import { adminAudit, type AuditCtx } from './admin-audit.js';
import { activeGroup } from './access.js';
import { toViews, type GroupView } from './group-view.js';
import type { GroupDeps } from './ports.js';
import { applyPatch } from './update-group.js';

export async function setCapacity(
  deps: GroupDeps,
  ctx: AuditCtx,
  id: string,
  change: { capacity: number; waitlist: boolean },
): Promise<GroupView> {
  const group = await activeGroup(deps, id);
  const audit = adminAudit(ctx, deps.clock(), {
    action: 'group.capacity.changed',
    targetType: 'group',
    targetId: id,
  });
  const next = await applyPatch(deps, id, group.version, change, [audit]);
  return (await toViews(deps, [next], ctx.actorId))[0]!;
}

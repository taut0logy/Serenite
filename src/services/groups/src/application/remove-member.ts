import { adminAudit, type AuditCtx } from './admin-audit.js';
import type { GroupDeps } from './ports.js';

export async function removeMember(
  deps: GroupDeps,
  ctx: AuditCtx,
  groupId: string,
  userId: string,
): Promise<void> {
  const now = deps.clock();
  const audit = adminAudit(ctx, now, {
    action: 'group.member.removed',
    targetType: 'user',
    targetId: userId,
  });
  await deps.memberships.removeMember(userId, groupId, now, [audit]);
}

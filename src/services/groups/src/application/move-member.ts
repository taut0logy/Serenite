import { adminAudit, type AuditCtx } from './admin-audit.js';
import { joinGroup } from './join-group.js';
import { GroupError, type JoinDeps } from './ports.js';

export async function moveMember(
  deps: JoinDeps,
  ctx: AuditCtx,
  groupId: string,
  userId: string,
  toGroupId: string,
): Promise<void> {
  if (toGroupId === groupId) throw new GroupError('request.invalid');
  if (!(await deps.memberships.isActive(userId, groupId))) throw new GroupError('group.not_member');
  const audit = adminAudit(ctx, deps.clock(), {
    action: 'group.member.moved',
    targetType: 'user',
    targetId: userId,
  });
  await joinGroup(deps, userId, toGroupId, { replacing: groupId, admin: { audit: [audit] } });
}

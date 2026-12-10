import { adminAudit, type AuditCtx } from './admin-audit.js';
import { groupChanged } from './group-changed.js';
import { GroupError, type GroupDeps } from './ports.js';

export async function archiveGroup(deps: GroupDeps, id: string, ctx?: AuditCtx): Promise<void> {
  const now = deps.clock();
  const archived = await deps.groups.archive(id, now, (g) => [
    groupChanged({ ...g, status: 'archived', version: g.version + 1 }),
    ...(ctx
      ? [adminAudit(ctx, now, { action: 'group.archived', targetType: 'group', targetId: id })]
      : []),
  ]);
  if (!archived) throw new GroupError('group.not_found');
}

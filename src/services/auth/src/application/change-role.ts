import type { Role } from '@serenite/contracts';
import { UserRolesChanged } from '@serenite/contracts';
import { isActiveAdmin } from '../domain/admin-users.js';
import { assertNotLastAdmin, assertNotSelf } from '../domain/admin-safeguards.js';
import { entry, orderRoles, targetOf, type AdminContext, type AdminDeps } from './admin-action.js';

export const changeRole = (
  deps: AdminDeps,
  ctx: AdminContext,
  targetId: string,
  roles: Role[],
): Promise<void> =>
  deps.users.transaction(async (tx) => {
    await tx.lockAdmins();
    const now = deps.clock();
    const target = await targetOf(tx, targetId);
    const next = orderRoles(roles);
    if (target.roles.includes('admin') && !next.includes('admin')) {
      assertNotSelf(ctx.actorId, targetId);
      assertNotLastAdmin(isActiveAdmin(target, now), await tx.activeAdmins(now));
    }
    await tx.setRoles(targetId, next);
    await tx.events.publish(UserRolesChanged, {
      subject: targetId,
      data: { userId: targetId, roles: next },
      aggregateVersion: now.getTime(),
    });
    const removed = target.roles.some((r) => !next.includes(r));
    const added = next.some((r) => !target.roles.includes(r));
    if (removed || (added && ctx.actorId !== targetId)) await tx.revokeSessions(targetId);
    await tx.audit(entry(deps, ctx, 'user.role.changed', targetId));
  });

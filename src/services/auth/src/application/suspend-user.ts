import { UserSuspended } from '@serenite/contracts';
import { AdminRuleError, assertNotLastAdmin, assertNotSelf } from '../domain/admin-safeguards.js';
import { isActiveAdmin } from '../domain/admin-users.js';
import { emailRequested } from './account-events.js';
import { entry, targetOf, type AdminContext, type AdminDeps } from './admin-action.js';

export const suspendUser = (
  deps: AdminDeps,
  ctx: AdminContext,
  targetId: string,
  until?: string,
): Promise<void> =>
  deps.users.transaction(async (tx) => {
    assertNotSelf(ctx.actorId, targetId);
    await tx.lockAdmins();
    const now = deps.clock();
    const expires = until === undefined ? null : new Date(until);
    if (expires && expires <= now) throw new AdminRuleError('admin.invalid_until');
    const target = await targetOf(tx, targetId);
    assertNotLastAdmin(isActiveAdmin(target, now), await tx.activeAdmins(now));
    await tx.ban(targetId, ctx.reason, expires);
    await tx.revokeSessions(targetId);
    await tx.events.publish(UserSuspended, {
      subject: targetId,
      data: { userId: targetId },
      aggregateVersion: now.getTime(),
    });
    await emailRequested(tx.events, targetId, {
      template: 'account-suspended',
      to: target.email,
      name: target.name,
    });
    await tx.audit(entry(deps, ctx, 'user.suspended', targetId));
  });

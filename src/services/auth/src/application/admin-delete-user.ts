import { AdminRuleError, assertNotLastAdmin, assertNotSelf } from '../domain/admin-safeguards.js';
import { isActiveAdmin } from '../domain/admin-users.js';
import { userDeleted } from './account-events.js';
import { entry, targetOf, type AdminContext, type AdminDeps } from './admin-action.js';

export const adminDeleteUser = (
  deps: AdminDeps,
  ctx: AdminContext,
  targetId: string,
  confirmEmail: string,
): Promise<void> =>
  deps.users.transaction(async (tx) => {
    assertNotSelf(ctx.actorId, targetId);
    await tx.lockAdmins();
    const now = deps.clock();
    const target = await targetOf(tx, targetId);
    if (target.email.toLowerCase() !== confirmEmail.toLowerCase()) {
      throw new AdminRuleError('admin.confirm_mismatch');
    }
    assertNotLastAdmin(isActiveAdmin(target, now), await tx.activeAdmins(now));
    await tx.revokeSessions(targetId);
    await userDeleted(tx.events, deps.clock, targetId);
    await tx.deleteUser(targetId);
    await tx.audit(entry(deps, ctx, 'user.deleted', targetId));
  });

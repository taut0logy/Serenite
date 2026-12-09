import { UserRestored } from '@serenite/contracts';
import { AdminRuleError } from '../domain/admin-safeguards.js';
import { isSuspended } from '../domain/admin-users.js';
import { entry, targetOf, type AdminContext, type AdminDeps } from './admin-action.js';

export const restoreUser = (deps: AdminDeps, ctx: AdminContext, targetId: string): Promise<void> =>
  deps.users.transaction(async (tx) => {
    const now = deps.clock();
    const target = await targetOf(tx, targetId);
    if (!isSuspended(target, now)) throw new AdminRuleError('admin.not_suspended');
    await tx.unban(targetId);
    await tx.events.publish(UserRestored, {
      subject: targetId,
      data: { userId: targetId },
      aggregateVersion: now.getTime(),
    });
    await tx.audit(entry(deps, ctx, 'user.restored', targetId));
  });

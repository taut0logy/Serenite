import { emailRequested } from './account-events.js';
import { entry, targetOf, type AdminContext, type AdminDeps } from './admin-action.js';

export const resetTwoFactor = (
  deps: AdminDeps,
  ctx: AdminContext,
  targetId: string,
): Promise<void> =>
  deps.users.transaction(async (tx) => {
    const target = await targetOf(tx, targetId);
    await tx.resetTwoFactor(targetId);
    await tx.revokeSessions(targetId);
    await emailRequested(tx.events, targetId, {
      template: 'two-factor-reset',
      to: target.email,
      name: target.name,
    });
    await tx.audit(entry(deps, ctx, 'user.two_factor.reset', targetId));
  });

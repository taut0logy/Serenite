import { entry, targetOf, type AdminContext, type AdminDeps } from './admin-action.js';

export const signOutEverywhere = (
  deps: AdminDeps,
  ctx: AdminContext,
  targetId: string,
): Promise<void> =>
  deps.users.transaction(async (tx) => {
    await targetOf(tx, targetId);
    await tx.revokeSessions(targetId);
    await tx.audit(entry(deps, ctx, 'user.signed_out', targetId));
  });

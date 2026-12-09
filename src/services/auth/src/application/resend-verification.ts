import { AdminRuleError } from '../domain/admin-safeguards.js';
import { entry, targetOf, type AdminContext, type AdminDeps } from './admin-action.js';
import type { VerificationMailer } from './ports.js';

export async function resendVerification(
  deps: AdminDeps & { mail: VerificationMailer },
  ctx: AdminContext,
  targetId: string,
): Promise<void> {
  const email = await deps.users.transaction(async (tx) => {
    const target = await targetOf(tx, targetId);
    if (target.emailVerified) throw new AdminRuleError('admin.already_verified');
    await tx.audit(entry(deps, ctx, 'user.verification.resent', targetId));
    return target.email;
  });
  await deps.mail(email);
}

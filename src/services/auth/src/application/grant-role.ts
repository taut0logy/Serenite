import { ROLES, type Role } from '@serenite/contracts';
import { AdminRuleError } from '../domain/admin-safeguards.js';
import type { AdminDeps } from './admin-action.js';
import { changeRole } from './change-role.js';

export async function grantRole(
  deps: AdminDeps,
  input: { email: string; role: Role; reason: string },
): Promise<void> {
  if (!ROLES.includes(input.role)) throw new Error(`unknown role ${input.role}`);
  const target = await deps.users.byEmail(input.email);
  if (!target) throw new AdminRuleError('auth.user_not_found');
  await changeRole(
    deps,
    { actorId: 'system', actorRole: 'system', requestId: 'cli', reason: input.reason },
    target.id,
    [...new Set<Role>([...target.roles, input.role])],
  );
}

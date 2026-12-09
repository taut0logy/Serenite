import { ROLES, type Role } from '@serenite/contracts';
import { AdminRuleError } from '../domain/admin-safeguards.js';
import type { AuditEntry } from '../domain/audit.js';
import type { AdminTx, AdminUser, AdminUsers, Clock } from './ports.js';

export interface AdminDeps {
  users: AdminUsers;
  clock: Clock;
  newId: () => string;
}

export interface AdminContext {
  actorId: string;
  requestId: string;
  reason: string;
  actorRole?: string;
}

export const entry = (
  deps: AdminDeps,
  ctx: AdminContext,
  action: string,
  targetId: string,
): AuditEntry => ({
  id: deps.newId(),
  at: deps.clock().toISOString(),
  actorId: ctx.actorId,
  actorRole: ctx.actorRole ?? 'admin',
  action,
  targetType: 'user',
  targetId,
  service: 'auth',
  reason: ctx.reason,
  requestId: ctx.requestId,
});

export async function targetOf(tx: AdminTx, id: string): Promise<AdminUser> {
  const user = await tx.user(id);
  if (!user) throw new AdminRuleError('auth.user_not_found');
  return user;
}

export const orderRoles = (roles: readonly Role[]): Role[] =>
  ROLES.filter((r) => roles.includes(r));

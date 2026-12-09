import {
  ADMIN_USERS_PAGE,
  decodeUserCursor,
  encodeUserCursor,
  isSuspended,
  type UserStatus,
} from '../domain/admin-users.js';
import type { AdminUser, AdminUsers, Clock } from './ports.js';
import type { UserFilter } from '../domain/admin-users.js';

export class InvalidUserCursorError extends Error {}

export const view = (u: AdminUser, now: Date) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  createdAt: u.createdAt.toISOString(),
  roles: u.roles,
  status: (isSuspended(u, now) ? 'suspended' : 'active') as UserStatus,
  lastSignInAt: u.lastSignInAt?.toISOString() ?? null,
});

export async function listUsers(
  deps: { users: AdminUsers; clock: Clock },
  filter: UserFilter,
  cursor?: string,
) {
  const after = cursor === undefined ? undefined : decodeUserCursor(cursor);
  if (after === null) throw new InvalidUserCursorError();
  const now = deps.clock();
  const rows = await deps.users.list(filter, now, ADMIN_USERS_PAGE + 1, after);
  const page = rows.slice(0, ADMIN_USERS_PAGE);
  const last = page.at(-1);
  const items = page.map((u) => view(u, now));
  return rows.length > ADMIN_USERS_PAGE && last
    ? { items, next: encodeUserCursor({ createdAt: last.createdAt.toISOString(), id: last.id }) }
    : { items };
}

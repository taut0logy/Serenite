import { ROLES, type Role } from '@serenite/contracts';

// Better Auth's admin plugin stores roles as one comma-separated string.
export const parseRoles = (stored: string): Role[] =>
  stored
    .split(',')
    .map((r) => r.trim())
    .filter((r): r is Role => ROLES.includes(r as Role));

export const isRoleList = (stored: string): boolean =>
  parseRoles(stored).length === stored.split(',').length;

import { ROLES, type Role } from '@serenite/contracts';

export const parseRoles = (stored: string): Role[] =>
  stored
    .split(',')
    .map((r) => r.trim())
    .filter((r): r is Role => ROLES.includes(r as Role));

export const isRoleList = (stored: string): boolean =>
  parseRoles(stored).length === stored.split(',').length;

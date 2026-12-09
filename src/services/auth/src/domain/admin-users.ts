import { ROLES, type Role } from '@serenite/contracts';
import { z } from 'zod';

export const ADMIN_USERS_PAGE = 50;

export const STATUSES = ['active', 'suspended', 'deletion_pending'] as const;
export type UserStatus = (typeof STATUSES)[number];

export const isSuspended = (u: { banned: boolean; banExpires: Date | null }, now: Date): boolean =>
  u.banned && (u.banExpires === null || u.banExpires > now);

export const isActiveAdmin = (
  u: { roles: Role[]; banned: boolean; banExpires: Date | null },
  now: Date,
): boolean => u.roles.includes('admin') && !isSuspended(u, now);

const reason = z.string().trim().min(1).max(500);
export const idParams = z.object({ id: z.string().min(1).max(100) });
export const reasonBody = z.strictObject({ reason });
export const rolesBody = z.strictObject({
  roles: z.array(z.enum(ROLES)).min(1).max(ROLES.length),
  reason,
});
export const suspendBody = z.strictObject({
  reason,
  until: z.iso.datetime({ offset: true }).optional(),
});
export const deleteBody = z.strictObject({ reason, confirmEmail: z.email() });

export const listQuery = z.object({
  q: z.string().trim().min(1).max(200).optional(),
  role: z.enum(ROLES).optional(),
  status: z.enum(['active', 'suspended']).optional(),
  cursor: z.string().max(300).optional(),
});
export type UserFilter = Omit<z.infer<typeof listQuery>, 'cursor'>;

export const userView = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  createdAt: z.iso.datetime(),
  roles: z.array(z.enum(ROLES)),
  status: z.enum(STATUSES),
  lastSignInAt: z.iso.datetime().nullable(),
});
export const userDetail = userView.extend({
  sessions: z.array(
    z.object({ id: z.string(), device: z.string().nullable(), lastSeenAt: z.iso.datetime() }),
  ),
});
export const userPage = z.object({ items: z.array(userView), next: z.string().optional() });

export interface UserCursor {
  createdAt: string;
  id: string;
}

export const encodeUserCursor = (c: UserCursor): string =>
  Buffer.from(`${c.createdAt}|${c.id}`).toString('base64url');

export function decodeUserCursor(raw: string): UserCursor | null {
  const [createdAt, id, extra] = Buffer.from(raw, 'base64url').toString().split('|');
  if (!createdAt || !id || extra !== undefined || !z.iso.datetime().safeParse(createdAt).success) {
    return null;
  }
  return { createdAt, id };
}

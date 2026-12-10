import { authedApi } from '@/lib/api';
import { adminCall, keyed } from '../admin-call';

const { auth } = authedApi;

export const ROLES = ['user', 'facilitator', 'responder', 'admin'] as const;
export const STATUSES = ['active', 'suspended'] as const;
export type Role = (typeof ROLES)[number];
export type Status = (typeof STATUSES)[number];
export interface UserFilter {
  q?: string;
  role?: Role;
  status?: Status;
}

const path = (id: string) => ({ params: { path: { id } } });
const withBody = <B>(id: string, key: string, body: B) => ({
  ...path(id),
  body,
  headers: keyed(key),
});

export const usersApi = {
  list: (filter: UserFilter, cursor?: string) =>
    adminCall(() =>
      auth.GET('/v1/auth/admin/users', {
        params: { query: { ...filter, ...(cursor && { cursor }) } },
      }),
    ),

  get: (id: string) => adminCall(() => auth.GET('/v1/auth/admin/users/{id}', path(id))),

  setRoles: (id: string, key: string, roles: Role[], reason: string) =>
    adminCall(() =>
      auth.PUT('/v1/auth/admin/users/{id}/roles', withBody(id, key, { roles, reason })),
    ),

  suspend: (id: string, key: string, reason: string, until?: string) =>
    adminCall(() =>
      auth.POST(
        '/v1/auth/admin/users/{id}/suspend',
        withBody(id, key, { reason, ...(until && { until }) }),
      ),
    ),

  restore: (id: string, key: string, reason: string) =>
    adminCall(() => auth.POST('/v1/auth/admin/users/{id}/restore', withBody(id, key, { reason }))),

  signOut: (id: string, key: string, reason: string) =>
    adminCall(() => auth.POST('/v1/auth/admin/users/{id}/sign-out', withBody(id, key, { reason }))),

  resendVerification: (id: string, key: string, reason: string) =>
    adminCall(() =>
      auth.POST('/v1/auth/admin/users/{id}/resend-verification', withBody(id, key, { reason })),
    ),

  resetTwoFactor: (id: string, key: string, reason: string) =>
    adminCall(() =>
      auth.POST('/v1/auth/admin/users/{id}/reset-two-factor', withBody(id, key, { reason })),
    ),

  remove: (id: string, key: string, reason: string, confirmEmail: string) =>
    adminCall(() =>
      auth.DELETE('/v1/auth/admin/users/{id}', withBody(id, key, { reason, confirmEmail })),
    ),
};

export type UserSummary = Awaited<ReturnType<typeof usersApi.list>>['items'][number];
export type UserDetail = Awaited<ReturnType<typeof usersApi.get>>;

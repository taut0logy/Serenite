import { authedApi } from '@/lib/api';
import { adminCall, keyed } from '../admin-call';

const { groups } = authedApi;
const base = (id: string) => ({ params: { path: { id } } });
const member = (id: string, userId: string) => ({ params: { path: { id, userId } } });

export const membersApi = {
  list: (id: string) =>
    adminCall(() => groups.GET('/v1/groups/admin/groups/{id}/members', base(id))),

  remove: (id: string, userId: string, key: string, reason: string) =>
    adminCall(() =>
      groups.DELETE('/v1/groups/admin/groups/{id}/members/{userId}', {
        ...member(id, userId),
        body: { reason },
        headers: keyed(key),
      }),
    ),

  move: (id: string, userId: string, key: string, toGroupId: string, reason: string) =>
    adminCall(() =>
      groups.POST('/v1/groups/admin/groups/{id}/members/{userId}/move', {
        ...member(id, userId),
        body: { toGroupId, reason },
        headers: keyed(key),
      }),
    ),

  capacity: (id: string, key: string, capacity: number, waitlist: boolean) =>
    adminCall(() =>
      groups.PUT('/v1/groups/admin/groups/{id}/capacity', {
        ...base(id),
        body: { capacity, waitlist },
        headers: keyed(key),
      }),
    ),
};

export type Member = Awaited<ReturnType<typeof membersApi.list>>[number];

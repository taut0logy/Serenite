import { authedApi } from '@/lib/api';
import { adminCall, keyed } from '../admin-call';

const { groups, notify } = authedApi;

export const safetyApi = {
  health: () => adminCall(() => groups.GET('/v1/groups/admin/support/health')),

  responders: () => adminCall(() => notify.GET('/v1/notifications/admin/responders')),

  assign: (threadId: string, key: string, responderId: string, reason: string) =>
    adminCall(() =>
      groups.POST('/v1/groups/admin/support/{threadId}/assign', {
        params: { path: { threadId } },
        body: { responderId, reason },
        headers: keyed(key),
      }),
    ),
};

export type QueueHealth = Awaited<ReturnType<typeof safetyApi.health>>;
export type Responders = Awaited<ReturnType<typeof safetyApi.responders>>;

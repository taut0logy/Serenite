import { authedApi } from '@/lib/api';
import { adminCall, keyed } from '../admin-call';

const { analytics } = authedApi;
const seqPath = (seq: number) => ({ params: { path: { seq } } });

export const failedApi = {
  list: async (_filter: null, cursor?: string) => {
    const page = await adminCall(() =>
      analytics.GET('/v1/analytics/admin/failed-events', {
        params: { query: cursor ? { cursor: Number(cursor) } : {} },
      }),
    );
    return {
      items: page.items,
      next: page.nextCursor === null ? undefined : String(page.nextCursor),
    };
  },

  retry: (seq: number, key: string, reason: string) =>
    adminCall(() =>
      analytics.POST('/v1/analytics/admin/failed-events/{seq}/retry', {
        ...seqPath(seq),
        body: { reason },
        headers: keyed(key),
      }),
    ),

  discard: (seq: number, key: string, reason: string) =>
    adminCall(() =>
      analytics.POST('/v1/analytics/admin/failed-events/{seq}/discard', {
        ...seqPath(seq),
        body: { reason },
        headers: keyed(key),
      }),
    ),
};

export type FailedEvent = Awaited<ReturnType<typeof failedApi.list>>['items'][number];

import { authedApi } from '@/lib/api';
import { adminCall } from '../admin-call';

export const overviewApi = {
  load: () =>
    adminCall(() =>
      authedApi.analytics.GET('/v1/analytics/admin/overview', {
        params: { query: { weeks: 8 } },
      }),
    ),
};

export type OverviewWeek = Awaited<ReturnType<typeof overviewApi.load>>['weeks'][number];

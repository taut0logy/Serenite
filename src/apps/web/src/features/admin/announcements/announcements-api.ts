import { authedApi } from '@/lib/api';
import { adminCall, keyed } from '../admin-call';
import type { Audience, toBody } from './announcement-form';

const { notify } = authedApi;
const BASE = '/v1/notifications/admin/announcements';

export const announcementsApi = {
  list: () => adminCall(() => notify.GET(BASE)),

  preview: (audience: Audience) =>
    adminCall(() =>
      notify.POST(`${BASE}/preview`, { body: { audience }, headers: keyed(crypto.randomUUID()) }),
    ),

  create: (key: string, body: ReturnType<typeof toBody>) =>
    adminCall(() => notify.POST(BASE, { body, headers: keyed(key) })),

  cancel: (id: string, key: string) =>
    adminCall(() =>
      notify.DELETE(`${BASE}/{id}`, { params: { path: { id } }, headers: keyed(key) }),
    ),
};

export type Announcement = Awaited<ReturnType<typeof announcementsApi.list>>['items'][number];

import { authedApi } from '@/lib/api';
import { adminCall, keyed } from '../admin-call';
import type { toBody } from './entry-form';

const { notify } = authedApi;
const path = (id: string) => ({ params: { path: { id } } });

export const crisisApi = {
  list: () => adminCall(() => notify.GET('/v1/notifications/admin/crisis')),

  draft: (key: string, entries: ReturnType<typeof toBody>) =>
    adminCall(() =>
      notify.POST('/v1/notifications/admin/crisis', { body: { entries }, headers: keyed(key) }),
    ),

  sign: (id: string, key: string, reason: string, verifiedOn: string) =>
    adminCall(() =>
      notify.POST('/v1/notifications/admin/crisis/{id}/sign', {
        ...path(id),
        body: { reason, verifiedOn },
        headers: keyed(key),
      }),
    ),

  cancel: (id: string, key: string, reason: string) =>
    adminCall(() =>
      notify.POST('/v1/notifications/admin/crisis/{id}/cancel', {
        ...path(id),
        body: { reason },
        headers: keyed(key),
      }),
    ),
};

export type CrisisList = Awaited<ReturnType<typeof crisisApi.list>>;
export type CrisisVersion = CrisisList['drafts'][number];

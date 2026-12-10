import { authedApi, accessToken } from '@/lib/api';
import { adminCall } from '../admin-call';

export interface AuditFilter {
  actor?: string;
  target?: string;
  action?: string;
  service?: string;
  from?: string;
  to?: string;
}

const compact = (filter: AuditFilter) =>
  Object.fromEntries(Object.entries(filter).filter(([, v]) => v)) as Record<string, string>;

export const auditApi = {
  list: (filter: AuditFilter, cursor?: string) =>
    adminCall(() =>
      authedApi.auth.GET('/v1/auth/admin/audit', {
        params: { query: { ...compact(filter), ...(cursor && { cursor }) } },
      }),
    ),

  csv: (filter: AuditFilter) =>
    adminCall<Blob>(async () => {
      const query = new URLSearchParams(compact(filter));
      const response = await fetch(`/v1/auth/admin/audit.csv?${query}`, {
        headers: { authorization: `Bearer ${await accessToken()}` },
      });
      return {
        data: response.ok ? await response.blob() : undefined,
        error: response.ok ? undefined : await response.json().catch(() => undefined),
        response,
      };
    }),
};

export type AuditEntry = Awaited<ReturnType<typeof auditApi.list>>['items'][number];

'use client';

import { useTranslations } from 'next-intl';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { Button } from '@/components/ui/button';
import { AccountSection } from '@/features/account/account-section';
import { useAdminLoad } from '@/features/admin/use-admin-load';
import { redirectIfUnauthorized } from '@/features/auth/unauthorized';
import { Link } from '@/i18n/navigation';
import { loadRoster } from './admin-api';
import { EmptyNote } from '@/components/empty-note';

export function RosterSection({ groupId }: { groupId: string }) {
  const t = useTranslations('groupAdmin.roster');
  const { data, error, reload } = useAdminLoad(() =>
    loadRoster(groupId).catch((cause: unknown) => {
      redirectIfUnauthorized(cause);
      throw cause;
    }),
  );
  return (
    <AccountSection title={t('title')} description={t('description')}>
      {error != null && <LoadFailed message={t('loadFailed')} onRetry={() => void reload()} />}
      {error == null && !data && <LoadingStatus />}
      {data && data.length === 0 && <EmptyNote>{t('empty')}</EmptyNote>}
      {data && data.length > 0 && (
        <ul className="grid gap-2">
          {data.map((m) => (
            <li
              key={m.userId}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border-2 border-border bg-card p-3"
            >
              <span className="min-w-0 break-words font-medium">{m.name}</span>
              <Button asChild variant="outline">
                <Link href={`/groups/${groupId}/members/${m.userId}/assessments`}>{t('view')}</Link>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </AccountSection>
  );
}

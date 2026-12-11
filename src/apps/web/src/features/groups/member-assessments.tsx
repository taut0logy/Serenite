'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { Button } from '@/components/ui/button';
import { useAdminLoad } from '@/features/admin/use-admin-load';
import { BandBadge } from '@/features/assessment/band-badge';
import { redirectIfUnauthorized } from '@/features/auth/unauthorized';
import { Link } from '@/i18n/navigation';
import { loadMemberAssessments } from './member-assessments-api';
import { memberProblemKind } from './member-problem';
import { EmptyNote } from '@/components/empty-note';

export function MemberAssessments({ groupId, userId }: { groupId: string; userId: string }) {
  const t = useTranslations('groups.memberAssessments');
  const format = useFormatter();
  const { data, error, reload } = useAdminLoad(() =>
    loadMemberAssessments(userId).catch((cause: unknown) => {
      redirectIfUnauthorized(cause);
      throw cause;
    }),
  );

  return (
    <div className="grid gap-4">
      <Button asChild variant="link" className="justify-self-start px-0">
        <Link href={`/groups/manage/${groupId}`}>{t('back')}</Link>
      </Button>
      {error != null && memberProblemKind(error) === 'notFound' && (
        <p role="status">{t('notFound')}</p>
      )}
      {error != null && memberProblemKind(error) !== 'notFound' && (
        <LoadFailed message={t(memberProblemKind(error))} onRetry={() => void reload()} />
      )}
      {error == null && !data && <LoadingStatus />}
      {data && data.length === 0 && <EmptyNote>{t('empty')}</EmptyNote>}
      {data && data.length > 0 && (
        <ul className="grid gap-2">
          {data.map((entry, index) => (
            <li
              key={`${entry.completedAt}-${index}`}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border-2 border-border bg-card p-3"
            >
              <time dateTime={entry.completedAt}>
                {format.dateTime(new Date(entry.completedAt), { dateStyle: 'long' })}
              </time>
              <BandBadge band={entry.band} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

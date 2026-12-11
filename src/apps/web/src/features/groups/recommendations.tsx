'use client';

import { useTranslations } from 'next-intl';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { AssessmentNeeded } from './assessment-needed';
import { GroupCard } from './group-card';
import { loadRecommended } from './groups-api';
import { PausedNotice } from './paused-notice';
import { groupProblemKey, problemCode } from './problem-message';
import { useLoad } from './use-load';
import { EmptyNote } from '@/components/empty-note';

export function Recommendations() {
  const t = useTranslations('groups.recommended');
  const tp = useTranslations('groups');
  const recs = useLoad(loadRecommended);
  if (recs.status === 'loading') return <LoadingStatus />;
  if (recs.status === 'failed' || !recs.data)
    return (
      <LoadFailed
        message={`${t('loadFailed')} ${tp(groupProblemKey(problemCode(recs.failure)))}`}
        onRetry={() => void recs.reload()}
      />
    );
  const { status, items } = recs.data;
  if (status === 'paused') return <PausedNotice />;
  if (status === 'no_assessment') return <AssessmentNeeded />;
  return (
    <section className="grid gap-5" aria-labelledby="recommended-title">
      <h2 id="recommended-title" className="section-title">
        {t('title')}
      </h2>
      {status === 'limit_reached' && (
        <div className="grid gap-3">
          <p>{t('limit')}</p>
          <Button asChild variant="outline" className="justify-self-start">
            <Link href="/groups/mine">{tp('actions.mine')}</Link>
          </Button>
        </div>
      )}
      {status === 'ok' && items.length === 0 && <EmptyNote>{t('empty')}</EmptyNote>}
      {status === 'ok' && items.length > 0 && (
        <>
          <p className="-mt-2 text-muted-foreground">{t('intro')}</p>
          <ul className="grid gap-4 md:grid-cols-2">
            {items.map(({ group, reasons }) => (
              <li key={group.id} className="grid min-w-0">
                <GroupCard group={group} reasons={reasons} />
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

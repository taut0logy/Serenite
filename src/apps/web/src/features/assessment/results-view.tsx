'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { Button } from '@/components/ui/button';
import { useProblemMessage } from '@/features/auth/use-problem-message';
import { Link } from '@/i18n/navigation';
import { BandBadge } from './band-badge';
import { ComparisonList } from './comparison-list';
import { CrisisResources } from './crisis-resources';
import { DomainBars } from './domain-bars';
import { HistoryList } from './history-list';
import { RiskSupportNotice } from './risk-support-notice';
import { useResults } from './use-results';

export function ResultsView() {
  const t = useTranslations('results');
  const problem = useProblemMessage();
  const format = useFormatter();
  const results = useResults();
  const latest = results.items[0];
  const escalated = latest?.riskEscalated === true;

  return (
    <>
      {results.status === 'loading' && <LoadingStatus />}
      {results.status === 'failed' && (
        <LoadFailed
          message={`${t('loadFailed')} ${problem(results.failure)}`}
          onRetry={() => void results.load()}
        />
      )}
      {results.status === 'ready' && !latest && (
        <section className="grid gap-3" aria-labelledby="empty-title">
          <h2 id="empty-title" className="text-lg font-semibold">
            {t('empty.title')}
          </h2>
          <p>{t('empty.body')}</p>
          <Button asChild size="lg" className="justify-self-start">
            <Link href="/assessment">{t('empty.start')}</Link>
          </Button>
        </section>
      )}
      {results.status === 'ready' && latest && (
        <>
          {escalated && <RiskSupportNotice />}
          <section className="grid gap-4" aria-labelledby="latest-title">
            <h2 id="latest-title" className="text-lg font-semibold">
              {t('latest', {
                date: format.dateTime(new Date(latest.completedAt), { dateStyle: 'long' }),
              })}
            </h2>
            <div className="grid gap-2">
              {escalated ? (
                <p>{t('neutral')}</p>
              ) : (
                <>
                  <div>
                    <BandBadge band={latest.overallSeverity} />
                  </div>
                  <p>{t(`band.${latest.overallSeverity}.body`)}</p>
                </>
              )}
              {latest.qualityFlagged && <p className="text-muted-foreground">{t('quality')}</p>}
            </div>
            <DomainBars thetas={latest.thetas} />
            <p className="text-sm text-muted-foreground">{t('notDiagnosis')}</p>
          </section>
          <ComparisonList
            domains={results.comparison}
            failed={results.comparisonFailed}
            onRetry={() => void results.load()}
          />
          <HistoryList
            items={results.items}
            hasMore={results.hasMore}
            loadingMore={results.loadingMore}
            moreError={results.moreError}
            onMore={() => void results.loadMore()}
          />
          <Button asChild variant="outline" size="lg" className="justify-self-start">
            <Link href="/assessment">{t('again')}</Link>
          </Button>
        </>
      )}
      {!escalated && (
        <details className="rounded-md border p-3">
          <summary className="min-h-touch cursor-pointer py-2 font-medium">{t('support')}</summary>
          <div className="pt-2">
            <CrisisResources />
          </div>
        </details>
      )}
    </>
  );
}

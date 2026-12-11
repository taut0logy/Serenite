'use client';

import { ExternalLinkIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { Button } from '@/components/ui/button';
import { useAdminLoad } from '../use-admin-load';
import { useAdminProblem } from '../use-admin-problem';
import { grafanaUrl } from './overview-cells';
import { overviewApi } from './overview-api';
import { WeekCard } from './week-card';
import { EmptyNote } from '@/components/empty-note';

const GRAFANA = grafanaUrl(process.env.NEXT_PUBLIC_GRAFANA_URL);

export function OverviewBoard() {
  const t = useTranslations('admin.overview');
  const problem = useAdminProblem();
  const { data, error, reload } = useAdminLoad(overviewApi.load);
  return (
    <div className="grid gap-4">
      <div className="grid gap-1">
        <h1 className="page-title">{t('title')}</h1>
        <p className="text-muted-foreground">{t('description')}</p>
      </div>
      {GRAFANA && (
        <Button asChild variant="outline" className="justify-self-start">
          <a href={GRAFANA} target="_blank" rel="noreferrer">
            {t('grafana')}
            <ExternalLinkIcon aria-hidden />
          </a>
        </Button>
      )}
      {error ? (
        <LoadFailed
          message={`${t('loadFailed')} ${problem(error)}`}
          onRetry={() => void reload()}
        />
      ) : !data ? (
        <LoadingStatus />
      ) : data.weeks.length === 0 ? (
        <EmptyNote>{t('empty')}</EmptyNote>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">{t('note')}</p>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {data.weeks.map((week) => (
              <WeekCard key={week.week} week={week} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

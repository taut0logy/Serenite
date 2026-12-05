'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { Button } from '@/components/ui/button';
import { redirectIfUnauthorized } from '@/features/auth/unauthorized';
import { useProblemMessage } from '@/features/auth/use-problem-message';
import { Link } from '@/i18n/navigation';
import { loadReassessment } from './profile-api';
import { dueState } from './results-model';

type Reassessment = Awaited<ReturnType<typeof loadReassessment>>;

export function ReassessmentCard() {
  const t = useTranslations('results.reassess');
  const problem = useProblemMessage();
  const format = useFormatter();
  const [data, setData] = useState<Reassessment | null>(null);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await loadReassessment());
    } catch (cause) {
      redirectIfUnauthorized(cause);
      setError(cause);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (error != null)
    return (
      <LoadFailed message={`${t('loadFailed')} ${problem(error)}`} onRetry={() => void load()} />
    );
  if (!data) return <LoadingStatus className="p-2" />;
  const state = dueState(data, Date.now());
  const date = data.dueAt ? format.dateTime(new Date(data.dueAt), { dateStyle: 'long' }) : '';
  return (
    <div className="grid gap-3">
      <p role="status">{t(state, { date })}</p>
      <div className="flex flex-wrap gap-2">
        <Button asChild size="lg">
          <Link href="/assessment">{state === 'none' ? t('first') : t('start')}</Link>
        </Button>
        {data.hasAssessment && (
          <Button asChild variant="outline" size="lg">
            <Link href="/assessment/results">{t('results')}</Link>
          </Button>
        )}
      </div>
    </div>
  );
}

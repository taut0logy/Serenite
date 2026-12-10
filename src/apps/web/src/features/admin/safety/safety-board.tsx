'use client';

import { useTranslations } from 'next-intl';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { useAdminLoad } from '../use-admin-load';
import { useAdminProblem } from '../use-admin-problem';
import { QueueHealth } from './queue-health';
import { RespondersPanel } from './responders-panel';
import { safetyApi } from './safety-api';

const loadBoth = async () => {
  const [health, responders] = await Promise.all([safetyApi.health(), safetyApi.responders()]);
  return { health, responders };
};

export function SafetyBoard() {
  const t = useTranslations('admin.safety');
  const problem = useAdminProblem();
  const { data, error, reload } = useAdminLoad(loadBoth);
  if (error) {
    return (
      <LoadFailed message={`${t('loadFailed')} ${problem(error)}`} onRetry={() => void reload()} />
    );
  }
  if (!data) return <LoadingStatus />;
  return (
    <div className="grid gap-8">
      <RespondersPanel data={data.responders} />
      <QueueHealth
        health={data.health}
        responders={data.responders.responders}
        onChanged={() => void reload()}
      />
    </div>
  );
}

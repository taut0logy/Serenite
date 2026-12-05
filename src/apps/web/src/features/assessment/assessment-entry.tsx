'use client';

import { useTranslations } from 'next-intl';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { PageContainer } from '@/components/shell/page-container';
import { authClient } from '@/features/auth/auth-client';
import { VaultGate } from '@/features/vault/vault-gate';
import { AssessmentFlow } from './assessment-flow';
import { CrisisResources } from './crisis-resources';

export function AssessmentEntry() {
  const t = useTranslations('assessment');
  const { data, isPending, refetch } = authClient.useSession();
  const problems = useTranslations('auth.problems');
  return (
    <PageContainer className="grid max-w-2xl gap-6 py-8 sm:py-12">
      <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
      {data ? (
        <VaultGate userId={data.user.id}>
          {(key) => <AssessmentFlow userId={data.user.id} vaultKey={key} />}
        </VaultGate>
      ) : isPending ? (
        <LoadingStatus />
      ) : (
        <LoadFailed message={problems('generic')} onRetry={() => void refetch()} />
      )}
      <details className="rounded-md border p-3">
        <summary className="min-h-touch cursor-pointer py-2 font-medium">
          {t('crisis.always')}
        </summary>
        <div className="pt-2">
          <CrisisResources />
        </div>
      </details>
    </PageContainer>
  );
}

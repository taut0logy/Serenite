'use client';

import { useTranslations } from 'next-intl';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { PageContainer } from '@/components/shell/page-container';
import { authClient } from '@/features/auth/auth-client';
import { VaultGate } from '@/features/vault/vault-gate';
import { AssessmentFlow } from './assessment-flow';
import { SupportDisclosure } from '@/features/crisis/support-disclosure';

export function AssessmentEntry() {
  const t = useTranslations('assessment');
  const { data, isPending, refetch } = authClient.useSession();
  const problems = useTranslations('auth.problems');
  return (
    <PageContainer className="grid max-w-2xl gap-6 py-8 sm:py-12">
      <h1 className="page-title">{t('title')}</h1>
      {data ? (
        <VaultGate userId={data.user.id}>
          {(key) => <AssessmentFlow userId={data.user.id} vaultKey={key} />}
        </VaultGate>
      ) : isPending ? (
        <LoadingStatus />
      ) : (
        <LoadFailed message={problems('generic')} onRetry={() => void refetch()} />
      )}
      <SupportDisclosure label={t('crisis.always')} />
    </PageContainer>
  );
}

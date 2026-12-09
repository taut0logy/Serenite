'use client';

import { useTranslations } from 'next-intl';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { PageContainer } from '@/components/shell/page-container';
import { Button } from '@/components/ui/button';
import { authClient } from '@/features/auth/auth-client';
import { VaultGate } from '@/features/vault/vault-gate';
import { Link } from '@/i18n/navigation';
import { MoodMap } from './mood-map';

export function MapPage() {
  const t = useTranslations('diary.map');
  const problems = useTranslations('auth.problems');
  const { data, isPending, refetch } = authClient.useSession();
  return (
    <PageContainer className="grid max-w-2xl gap-6 py-8 sm:py-12">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
        <Button asChild variant="outline">
          <Link href="/diary">{t('back')}</Link>
        </Button>
      </div>
      <p className="text-muted-foreground">{t('intro')}</p>
      {data ? (
        <VaultGate userId={data.user.id}>
          {(key) => <MoodMap userId={data.user.id} vaultKey={key} />}
        </VaultGate>
      ) : isPending ? (
        <LoadingStatus />
      ) : (
        <LoadFailed message={problems('generic')} onRetry={() => void refetch()} />
      )}
    </PageContainer>
  );
}

'use client';

import { CalendarDaysIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { PageContainer } from '@/components/shell/page-container';
import { authClient } from '@/features/auth/auth-client';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { VaultGate } from '@/features/vault/vault-gate';
import { DiaryBoard } from './diary-board';
import { SupportDisclosure } from '@/features/crisis/support-disclosure';

export function DiaryPage() {
  const t = useTranslations('diary');
  const problems = useTranslations('auth.problems');
  const { data, isPending, refetch } = authClient.useSession();
  return (
    <PageContainer className="grid max-w-2xl gap-6 py-8 sm:py-12">
      <h1 className="page-title">{t('title')}</h1>
      <p className="max-w-prose text-muted-foreground">{t('intro')}</p>
      <Button asChild variant="outline" className="justify-self-start">
        <Link href="/diary/map">
          <CalendarDaysIcon aria-hidden />
          {t('mapLink')}
        </Link>
      </Button>
      {data ? (
        <VaultGate userId={data.user.id}>
          {(key) => <DiaryBoard userId={data.user.id} vaultKey={key} />}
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

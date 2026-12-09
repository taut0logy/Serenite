'use client';

import { useTranslations } from 'next-intl';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { PageContainer } from '@/components/shell/page-container';
import { CrisisResources } from '@/features/assessment/crisis-resources';
import { authClient } from '@/features/auth/auth-client';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { VaultGate } from '@/features/vault/vault-gate';
import { CompanionBoard } from './companion-board';

export function CompanionPage() {
  const t = useTranslations('companion');
  const contacts = useTranslations('companionContacts');
  const settings = useTranslations('companionSettings');
  const problems = useTranslations('auth.problems');
  const { data, isPending, refetch } = authClient.useSession();
  return (
    <PageContainer className="grid max-w-2xl gap-6 py-8 sm:py-12">
      <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
      <p className="text-muted-foreground">{t('intro')}</p>
      {data ? (
        <VaultGate userId={data.user.id}>
          {(key) => <CompanionBoard userId={data.user.id} vaultKey={key} />}
        </VaultGate>
      ) : isPending ? (
        <LoadingStatus />
      ) : (
        <LoadFailed message={problems('generic')} onRetry={() => void refetch()} />
      )}
      <div className="flex flex-wrap gap-3">
        <Button asChild variant="outline">
          <Link href="/companion/contacts">{contacts('title')}</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/companion/settings">{settings('title')}</Link>
        </Button>
      </div>
      <details className="rounded-md border p-3">
        <summary className="min-h-touch cursor-pointer py-2 font-medium">
          {t('safety.always')}
        </summary>
        <div className="pt-2">
          <CrisisResources />
        </div>
      </details>
    </PageContainer>
  );
}

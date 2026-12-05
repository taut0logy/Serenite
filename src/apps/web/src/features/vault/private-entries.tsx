'use client';

import { useTranslations } from 'next-intl';
import { PageContainer } from '@/components/shell/page-container';
import { authClient } from '@/features/auth/auth-client';
import { VaultSettings } from './vault-settings';

export function PrivateEntries() {
  const t = useTranslations('vault');
  const { data } = authClient.useSession();
  return (
    <PageContainer className="grid max-w-2xl gap-6 py-8 sm:py-12">
      <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
      {data && <VaultSettings userId={data.user.id} />}
    </PageContainer>
  );
}

'use client';

import { useTranslations } from 'next-intl';
import { LoadingStatus } from '@/components/loading-status';
import { authClient } from '@/features/auth/auth-client';
import { DeleteEverythingSection } from '@/features/diary/delete-everything';
import { VaultSettings } from '@/features/vault/vault-settings';
import { AccountSection } from './account-section';
import { DeleteAccountSection } from './delete-account-section';
import { PasswordSection } from './password-section';
import { SessionsSection } from './sessions-section';
import { TwoFactorSection } from './two-factor-section';

export function SecurityPanel() {
  const t = useTranslations('account.security');
  const { data } = authClient.useSession();
  if (!data) return <LoadingStatus />;
  return (
    <>
      <PasswordSection />
      <TwoFactorSection enabled={Boolean(data.user.twoFactorEnabled)} />
      <SessionsSection currentId={data.session.id} />
      <AccountSection title={t('encryption.title')} description={t('encryption.description')}>
        <VaultSettings userId={data.user.id} />
      </AccountSection>
      <div className="grid gap-1 pt-2">
        <h2 className="text-xl font-semibold tracking-tight">{t('privacy.title')}</h2>
        <p className="text-muted-foreground">{t('privacy.description')}</p>
      </div>
      <DeleteEverythingSection />
      <DeleteAccountSection />
    </>
  );
}

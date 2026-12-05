'use client';

import { Loader2Icon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { PageContainer } from '@/components/shell/page-container';
import { authClient } from '@/features/auth/auth-client';
import { DeleteAccountSection } from './delete-account-section';
import { PrivateEntriesSection } from './private-entries-section';
import { ProfileSection } from './profile-section';
import { SessionsSection } from './sessions-section';
import { SignOutButton } from './sign-out-button';
import { TwoFactorSection } from './two-factor-section';

export function AccountHub() {
  const t = useTranslations('account');
  const status = useTranslations('status');
  const { data } = authClient.useSession();
  return (
    <PageContainer className="grid max-w-2xl gap-6 py-8 sm:py-12">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="grid gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
          <p className="text-muted-foreground">{t('description')}</p>
        </div>
        <SignOutButton />
      </div>
      {data ? (
        <>
          <ProfileSection key={data.user.id} user={data.user} />
          <TwoFactorSection enabled={Boolean(data.user.twoFactorEnabled)} />
          <SessionsSection currentId={data.session.id} />
          <PrivateEntriesSection />
          <DeleteAccountSection />
        </>
      ) : (
        <div role="status" className="flex justify-center p-8">
          <Loader2Icon className="size-6 animate-spin text-muted-foreground" aria-hidden />
          <span className="sr-only">{status('loading')}</span>
        </div>
      )}
    </PageContainer>
  );
}

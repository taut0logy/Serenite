'use client';

import { LoadingStatus } from '@/components/loading-status';
import { useTranslations } from 'next-intl';
import { PageContainer } from '@/components/shell/page-container';
import { authClient } from '@/features/auth/auth-client';
import { ConsentSection } from '@/features/assessment/consent-section';
import { ResearchConsentSection } from '@/features/assessment/research-consent-section';
import { DeleteEverythingSection } from '@/features/diary/delete-everything';
import { AssessmentSection } from './assessment-section';
import { GroupsSection } from './groups-section';
import { DeleteAccountSection } from './delete-account-section';
import { NotificationsSection } from './notifications-section';
import { PrivateEntriesSection } from './private-entries-section';
import { ProfileSection } from './profile-section';
import { SessionsSection } from './sessions-section';
import { SignOutButton } from './sign-out-button';
import { TwoFactorSection } from './two-factor-section';

export function AccountHub() {
  const t = useTranslations('account');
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
          <AssessmentSection />
          <ConsentSection />
          <ResearchConsentSection />
          <GroupsSection />
          <NotificationsSection />
          <PrivateEntriesSection />
          <DeleteEverythingSection />
          <DeleteAccountSection />
        </>
      ) : (
        <LoadingStatus />
      )}
    </PageContainer>
  );
}

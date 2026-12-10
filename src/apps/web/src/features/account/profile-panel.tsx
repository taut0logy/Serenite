'use client';

import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { LoadingStatus } from '@/components/loading-status';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { authClient } from '@/features/auth/auth-client';
import { AvatarHeader } from './avatar-header';
import { EmailChangeSection } from './email-change-section';
import { ProfileSection } from './profile-section';
import { SignInMethodsSection } from './sign-in-methods-section';

export function ProfilePanel() {
  const t = useTranslations('account.emailChange');
  const problems = useTranslations('auth.problems');
  const params = useSearchParams();
  const { data } = authClient.useSession();
  if (!data) return <LoadingStatus />;
  const { user } = data;
  return (
    <>
      {params.get('email') === 'changed' && (
        <Alert role="status">
          <AlertDescription>{t('done')}</AlertDescription>
        </Alert>
      )}
      {params.get('error') && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{problems('invalid_token')}</AlertDescription>
        </Alert>
      )}
      <AvatarHeader name={user.name} email={user.email} />
      <ProfileSection key={user.id} user={user} />
      <EmailChangeSection email={user.email} />
      <SignInMethodsSection />
    </>
  );
}

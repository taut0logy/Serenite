import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { AuthCard } from './auth-card';
import { AuthLink } from './auth-link';
import { RequestVerificationForm } from './request-verification-form';

export type VerifyOutcome = 'verified' | 'invalid' | 'waiting';

function Outcome({ outcome }: { outcome: 'verified' | 'waiting' }) {
  const t = useTranslations(`auth.verifyEmail.${outcome}`);
  return (
    <AuthCard focusTitle={outcome === 'verified'} title={t('title')} description={t('description')}>
      <Button asChild>
        <Link href="/sign-in">{t('action')}</Link>
      </Button>
    </AuthCard>
  );
}

function Invalid() {
  const t = useTranslations('auth.verifyEmail.invalid');
  return (
    <AuthCard
      focusTitle
      title={t('title')}
      description={t('description')}
      footer={<AuthLink href="/sign-in">{t('signIn')}</AuthLink>}
    >
      <RequestVerificationForm />
    </AuthCard>
  );
}

export function VerifyEmailResult({ outcome }: { outcome: VerifyOutcome }) {
  return outcome === 'invalid' ? <Invalid /> : <Outcome outcome={outcome} />;
}

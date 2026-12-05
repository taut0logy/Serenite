import { useTranslations } from 'next-intl';
import { AuthCard } from './auth-card';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';

export type VerifyOutcome = 'verified' | 'invalid' | 'waiting';

export function VerifyEmailResult({ outcome }: { outcome: VerifyOutcome }) {
  const t = useTranslations(`auth.verifyEmail.${outcome}`);
  return (
    <AuthCard focusTitle={outcome !== 'waiting'} title={t('title')} description={t('description')}>
      <Button asChild>
        <Link href="/sign-in">{t('action')}</Link>
      </Button>
    </AuthCard>
  );
}

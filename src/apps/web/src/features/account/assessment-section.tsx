import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { AccountSection } from './account-section';

export function AssessmentSection() {
  const t = useTranslations('account.assessment');
  return (
    <AccountSection title={t('title')} description={t('description')}>
      <Button asChild variant="outline" className="justify-self-start">
        <Link href="/assessment">{t('open')}</Link>
      </Button>
    </AccountSection>
  );
}

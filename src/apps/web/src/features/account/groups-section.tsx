import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { AccountSection } from './account-section';

export function GroupsSection() {
  const t = useTranslations('groups.account');
  return (
    <AccountSection title={t('title')} description={t('description')}>
      <Button asChild size="lg" className="justify-self-start">
        <Link href="/groups/mine">{t('open')}</Link>
      </Button>
    </AccountSection>
  );
}

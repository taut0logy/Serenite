import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { AccountSection } from './account-section';

export function NotificationsSection() {
  const t = useTranslations('notifications.settings');
  return (
    <AccountSection title={t('title')} description={t('hubDescription')}>
      <Button asChild variant="outline" className="justify-self-start">
        <Link href="/account/notifications">{t('open')}</Link>
      </Button>
    </AccountSection>
  );
}

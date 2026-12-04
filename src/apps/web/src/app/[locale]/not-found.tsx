import { useTranslations } from 'next-intl';
import { StatusMessage } from '@/components/shell/status-message';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';

export default function NotFound() {
  const t = useTranslations('errors.notFound');
  return (
    <StatusMessage
      title={t('title')}
      description={t('description')}
      action={
        <Button asChild>
          <Link href="/">{t('home')}</Link>
        </Button>
      }
    />
  );
}

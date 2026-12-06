import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';

export function NotAvailable() {
  const t = useTranslations('groupAdmin.notAvailable');
  return (
    <section className="grid gap-3" aria-labelledby="not-available-title">
      <h2 id="not-available-title" className="text-lg font-semibold">
        {t('title')}
      </h2>
      <p>{t('body')}</p>
      <Button asChild variant="outline" size="lg" className="justify-self-start">
        <Link href="/">{t('home')}</Link>
      </Button>
    </section>
  );
}

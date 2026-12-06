import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';

export function NotAvailable() {
  const t = useTranslations('support.notAvailable');
  return (
    <section className="grid justify-items-start gap-3" aria-labelledby="na-title">
      <h2 id="na-title" className="text-lg font-semibold">
        {t('title')}
      </h2>
      <p>{t('body')}</p>
      <Button asChild variant="outline" size="lg">
        <Link href="/support">{t('back')}</Link>
      </Button>
    </section>
  );
}

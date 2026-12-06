import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';

export function AssessmentNeeded() {
  const t = useTranslations('groups.checkin');
  return (
    <section className="grid gap-3 rounded-lg border p-4" aria-labelledby="checkin-title">
      <h2 id="checkin-title" className="text-lg font-semibold">
        {t('title')}
      </h2>
      <p>{t('body')}</p>
      <Button asChild size="lg" className="justify-self-start">
        <Link href="/assessment">{t('start')}</Link>
      </Button>
    </section>
  );
}

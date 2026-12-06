import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { CrisisResources } from '@/features/assessment/crisis-resources';
import { Link } from '@/i18n/navigation';

export function PausedNotice() {
  const t = useTranslations('groups.paused');
  return (
    <section className="grid gap-3 rounded-lg border-2 p-4" aria-labelledby="paused-title">
      <h2 id="paused-title" className="text-lg font-semibold">
        {t('title')}
      </h2>
      <p>{t('body')}</p>
      <Button asChild variant="outline" size="lg" className="justify-self-start">
        <Link href="/support">{t('support')}</Link>
      </Button>
      <CrisisResources />
    </section>
  );
}

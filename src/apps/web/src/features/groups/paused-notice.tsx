import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { CrisisResources } from '@/features/assessment/crisis-resources';
import { Link } from '@/i18n/navigation';

export function PausedNotice() {
  const t = useTranslations('groups.paused');
  return (
    <section
      className="grid gap-3 rounded-2xl border border-primary/25 bg-secondary/60 p-5 sm:p-6"
      aria-labelledby="paused-title"
    >
      <h2 id="paused-title" className="section-title">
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

import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';

export function AssessmentNeeded() {
  const t = useTranslations('groups.checkin');
  return (
    <section
      className="grid gap-4 rounded-lg border-2 border-ink bg-band p-6 text-band-foreground shadow-[8px_8px_0_var(--color-pink)] sm:p-10 dark:border-paper"
      aria-labelledby="checkin-title"
    >
      <h2 id="checkin-title" className="page-title">
        {t('title')}
      </h2>
      <p className="max-w-xl text-lg opacity-85">{t('body')}</p>
      <Button
        asChild
        size="lg"
        className="justify-self-start border-ink bg-paper text-ink shadow-[4px_4px_0_var(--color-ink)] hover:bg-sun hover:shadow-[6px_6px_0_var(--color-ink)]"
      >
        <Link href="/assessment">{t('start')}</Link>
      </Button>
    </section>
  );
}

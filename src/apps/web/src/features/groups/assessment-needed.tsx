import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';

export function AssessmentNeeded() {
  const t = useTranslations('groups.checkin');
  return (
    <section
      className="grid gap-4 rounded-3xl bg-band p-6 text-band-foreground sm:p-10"
      aria-labelledby="checkin-title"
    >
      <h2 id="checkin-title" className="section-title">
        {t('title')}
      </h2>
      <p className="max-w-xl text-lg opacity-85">{t('body')}</p>
      <Button
        asChild
        size="lg"
        className="justify-self-start bg-band-foreground text-band hover:bg-band-foreground/90"
      >
        <Link href="/assessment">{t('start')}</Link>
      </Button>
    </section>
  );
}

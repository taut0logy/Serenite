import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { CrisisResources } from './crisis-resources';

export function RiskSupportNotice() {
  const t = useTranslations('results.risk');
  return (
    <section
      className="grid gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-5 sm:p-6"
      aria-labelledby="risk-title"
    >
      <h2 id="risk-title" className="section-title">
        {t('title')}
      </h2>
      <p>{t('body')}</p>
      <CrisisResources />
      <p>{t('oneToOne')}</p>
      <Button asChild size="lg" className="justify-self-start">
        <Link href="/support?setup=1">{t('oneToOneLink')}</Link>
      </Button>
    </section>
  );
}

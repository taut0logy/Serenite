import { useTranslations } from 'next-intl';
import { CrisisResources } from './crisis-resources';

export function RiskSupportNotice() {
  const t = useTranslations('results.risk');
  return (
    <section className="grid gap-3 rounded-lg border-2 p-4" aria-labelledby="risk-title">
      <h2 id="risk-title" className="text-lg font-semibold">
        {t('title')}
      </h2>
      <p>{t('body')}</p>
      <CrisisResources />
    </section>
  );
}

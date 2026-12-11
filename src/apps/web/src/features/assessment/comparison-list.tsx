import { LoadFailed } from '@/components/load-failed';
import { useTranslations } from 'next-intl';
import type { Domain } from '@serenite/assessment-banks';
import type { loadComparison } from './results-api';

type Domains = NonNullable<Awaited<ReturnType<typeof loadComparison>>['domains']>;

export function ComparisonList({
  domains,
  failed,
  onRetry,
}: {
  domains: Domains | null;
  failed: boolean;
  onRetry: () => void;
}) {
  const t = useTranslations('results.comparison');
  const d = useTranslations('results.domains');
  return (
    <section
      className="grid gap-3 rounded-lg border-2 border-foreground bg-card p-5 sm:p-6"
      aria-labelledby="comparison-title"
    >
      <h2 id="comparison-title" className="section-title">
        {t('title')}
      </h2>
      {failed ? (
        <LoadFailed message={t('loadFailed')} onRetry={onRetry} />
      ) : domains ? (
        <ul className="grid gap-2">
          {domains.map(({ domain, verdict }) => (
            <li
              key={domain}
              className="flex flex-wrap justify-between gap-x-3 border-b-2 border-dashed border-foreground/25 pb-2 text-sm last:border-0"
            >
              <span className="font-medium">{d(domain as Domain)}</span>
              <span>{t(verdict)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">{t('needTwo')}</p>
      )}
    </section>
  );
}

import { DOMAINS } from '@serenite/assessment-banks';
import { useTranslations } from 'next-intl';
import { barFraction } from './results-model';
import type { HistoryItem } from './use-results';

export function DomainBars({ thetas }: { thetas: HistoryItem['thetas'] }) {
  const t = useTranslations('results');
  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted-foreground">{t('barNote')}</p>
      <ul className="grid gap-4">
        {DOMAINS.flatMap((domain) => {
          const estimate = thetas[domain];
          if (!estimate) return [];
          return (
            <li key={domain} className="grid gap-1">
              <span className="text-sm font-medium">{t(`domains.${domain}`)}</span>
              <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${barFraction(estimate.theta) * 100}%` }}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

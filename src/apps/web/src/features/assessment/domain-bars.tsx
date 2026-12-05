import { DOMAINS } from '@serenite/assessment-banks';
import { useTranslations } from 'next-intl';
import { domainLevel } from './results-model';
import type { HistoryItem } from './use-results';

export function DomainBars({ thetas }: { thetas: HistoryItem['thetas'] }) {
  const t = useTranslations('results');
  return (
    <ul className="grid gap-4">
      {DOMAINS.flatMap((domain) => {
        const estimate = thetas[domain];
        if (!estimate) return [];
        const { fraction, level } = domainLevel(estimate.theta);
        return (
          <li key={domain} className="grid gap-1">
            <div className="flex flex-wrap justify-between gap-x-3 text-sm">
              <span className="font-medium">{t(`domains.${domain}`)}</span>
              <span className="text-muted-foreground">{t(`level.${level}`)}</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
              <div
                className="h-full rounded-full bg-primary"
                style={{ width: `${fraction * 100}%` }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

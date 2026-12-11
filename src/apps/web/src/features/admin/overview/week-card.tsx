'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { cellText, localDate, METRICS, RISK_LEVELS } from './overview-cells';
import type { OverviewWeek } from './overview-api';

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="min-w-0 break-words text-muted-foreground">{label}</dt>
      <dd className="shrink-0 text-end font-medium">{value}</dd>
    </div>
  );
}

export function WeekCard({ week }: { week: OverviewWeek }) {
  const t = useTranslations('admin.overview');
  const format = useFormatter();
  const text = (value: number | null) => cellText(value, t('fewer'), (n) => format.number(n));
  const date = localDate(week.week);
  return (
    <article className="grid gap-3 rounded-lg border-2 border-border bg-card p-4 text-sm">
      <h3 className="font-medium">
        {t('weekOf', {
          date: Number.isNaN(date.getTime())
            ? week.week
            : format.dateTime(date, { dateStyle: 'medium' }),
        })}
      </h3>
      <dl className="grid gap-1.5">
        {METRICS.map((m) => (
          <Row key={m} label={t(`metrics.${m}`)} value={text(week[m])} />
        ))}
      </dl>
      <div className="grid gap-1.5">
        <h4 className="font-medium">{t('risk.title')}</h4>
        <dl className="grid gap-1.5">
          {RISK_LEVELS.map((level) => (
            <Row key={level} label={t(`risk.${level}`)} value={text(week.companionRisk[level])} />
          ))}
        </dl>
      </div>
    </article>
  );
}

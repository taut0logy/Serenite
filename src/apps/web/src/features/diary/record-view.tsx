'use client';

import { useLocale, useTranslations } from 'next-intl';
import type { DiaryRecord } from './diary-codec';

export function RecordView({ record }: { record: DiaryRecord }) {
  const t = useTranslations('diary.record');
  const locale = useLocale();
  const date = (day: string) =>
    new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(
      new Date(`${day}T00:00:00Z`),
    );
  return (
    <div className="grid gap-2 rounded-md border-2 border-dashed border-foreground/35 bg-muted p-3 text-sm">
      <p className="font-hand text-base text-link">{t('summary')}</p>
      <p className="break-words">{record.summary}</p>
      {record.themes && record.themes.length > 0 && (
        <ul aria-label={t('themes')} className="flex flex-wrap gap-2">
          {record.themes.map((theme) => (
            <li
              key={theme}
              className="rounded-sm border-2 border-ink bg-teal px-3 py-1 font-semibold break-words text-ink"
            >
              {theme}
            </li>
          ))}
        </ul>
      )}
      {record.plans && record.plans.length > 0 && (
        <>
          <p className="font-hand text-base text-link">{t('plans')}</p>
          <ul className="grid gap-1">
            {record.plans.map((plan, i) => (
              <li key={i} className="break-words">
                {plan.on ? `${date(plan.on)}: ${plan.text}` : plan.text}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

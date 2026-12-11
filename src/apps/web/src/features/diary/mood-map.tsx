'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import type { Bytes } from '@serenite/crypto';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { Button } from '@/components/ui/button';
import { addDays, addMonths, localToday, monthStart, periodEnd, weekStart } from './dates';
import { mapData, type Scale } from './map-data';
import { MapLegend } from './map-legend';
import { MoodCalendar } from './mood-calendar';
import { MoodLine } from './mood-line';
import { ThemeFilter } from './theme-filter';
import { useMap } from './use-map';
import { EmptyNote } from '@/components/empty-note';

const SCALES: Scale[] = ['day', 'week', 'month'];

export function MoodMap({ userId, vaultKey }: { userId: string; vaultKey: Bytes }) {
  const t = useTranslations('diary.map');
  const locale = useLocale();
  const today = localToday();
  const thisMonth = monthStart(today);
  const [scale, setScale] = useState<Scale>('day');
  const [month, setMonth] = useState(thisMonth);
  const [theme, setTheme] = useState<string | null>(null);

  const from =
    scale === 'day'
      ? month
      : scale === 'week'
        ? weekStart(addDays(today, -77))
        : addMonths(thisMonth, -11);
  const to = scale === 'day' ? periodEnd('month', month) : today;
  const { entries, rollups, status, reload } = useMap(userId, vaultKey, from, to, scale);
  const points = mapData(entries, { from, to }, scale, rollups);
  const themes = [...new Set(points.flatMap((p) => p.themes))].sort();
  const heading = new Intl.DateTimeFormat(locale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${month}T00:00:00Z`));

  return (
    <div className="grid gap-6">
      <div
        role="group"
        aria-label={t('scale')}
        className="flex w-fit max-w-full flex-wrap gap-1 rounded-md border-2 border-foreground bg-card p-1"
      >
        {SCALES.map((s) => (
          <Button
            key={s}
            variant={scale === s ? 'default' : 'ghost'}
            aria-pressed={scale === s}
            onClick={() => setScale(s)}
          >
            {t(`scales.${s}`)}
          </Button>
        ))}
      </div>
      {scale === 'day' && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button variant="outline" size="lg" onClick={() => setMonth(addMonths(month, -1))}>
            {t('earlier')}
          </Button>
          <h2 className="section-title">{heading}</h2>
          <Button
            variant="outline"
            size="lg"
            disabled={month >= thisMonth}
            onClick={() => setMonth(addMonths(month, 1))}
          >
            {t('later')}
          </Button>
        </div>
      )}
      {status === 'loading' && <LoadingStatus />}
      {status === 'failed' && (
        <LoadFailed message={t('loadFailed')} onRetry={() => void reload()} />
      )}
      {status === 'ready' && (
        <>
          {points.length === 0 && <EmptyNote>{t('empty')}</EmptyNote>}
          <ThemeFilter themes={themes} value={theme} onChange={setTheme} />
          <div className="grid gap-6 rounded-lg border-2 border-foreground bg-card p-3 shadow-[6px_6px_0_var(--color-teal)] sm:p-5">
            {scale === 'day' && (
              <MoodCalendar month={month} points={points} theme={theme} label={t('calendar')} />
            )}
            <MoodLine points={points} from={from} to={to} scale={scale} theme={theme} />
          </div>
          <MapLegend />
        </>
      )}
    </div>
  );
}

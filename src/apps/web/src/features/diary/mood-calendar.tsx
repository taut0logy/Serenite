'use client';

import { useLocale } from 'next-intl';
import { cn } from '@/lib/utils';
import { addDays, periodEnd } from './dates';
import { filledStyle, hatchedStyle } from './mood-style';
import { MoodFace } from './mood-picker';
import type { MapPoint } from './map-data';
import { usePointLabel } from './map-labels';

export function MoodCalendar({
  month,
  points,
  theme,
  label,
}: {
  month: string;
  points: MapPoint[];
  theme: string | null;
  label: string;
}) {
  const locale = useLocale();
  const labelOf = usePointLabel('day');
  const lead = (new Date(`${month}T00:00:00Z`).getUTCDay() + 6) % 7;
  const last = Number(periodEnd('month', month).slice(8));
  const byDay = new Map(points.map((p) => [p.start, p]));
  const weekday = (i: number) =>
    new Intl.DateTimeFormat(locale, { weekday: 'narrow', timeZone: 'UTC' }).format(
      new Date(`${addDays('2024-01-01', i)}T00:00:00Z`),
    );

  return (
    <div className="grid gap-1">
      <div aria-hidden className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground">
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i}>{weekday(i)}</span>
        ))}
      </div>
      <ol aria-label={label} className="grid grid-cols-7 gap-1">
        {Array.from({ length: lead }, (_, i) => (
          <li key={`lead-${i}`} aria-hidden />
        ))}
        {Array.from({ length: last }, (_, i) => {
          const day = addDays(month, i);
          const point = byDay.get(day);
          const mood = point?.userMood ?? point?.aiMood;
          const source = point?.userMood ? 'user' : point?.aiMood ? 'ai' : point ? 'plain' : 'none';
          return (
            <li key={day} className="min-w-0">
              <div
                role="img"
                aria-label={labelOf(day, point)}
                data-source={source}
                style={
                  mood ? (source === 'user' ? filledStyle(mood) : hatchedStyle(mood)) : undefined
                }
                className={cn(
                  'relative grid aspect-square place-items-center rounded-md border pt-2.5 sm:pt-0',
                  mood && source === 'user' && 'border-ink text-ink',
                  source === 'ai' && 'border-2',
                  theme && !point?.themes.includes(theme) && 'opacity-30',
                )}
              >
                <span className="absolute top-0.5 left-0.5 rounded bg-background/80 px-0.5 text-[0.65rem] leading-none">
                  {i + 1}
                </span>
                {mood && (
                  <span className={cn('rounded-full', source === 'ai' && 'bg-background/80')}>
                    <MoodFace mood={mood} className="size-3.5 sm:size-4" />
                  </span>
                )}
                {point?.disagree && (
                  <span className="absolute right-0.5 bottom-0.5 size-2 rounded-full bg-foreground" />
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

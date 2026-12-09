'use client';

import { useLocale, useTranslations } from 'next-intl';
import type { MapPoint, Scale } from './map-data';

export function usePointLabel(scale: Scale) {
  const t = useTranslations('diary.map');
  const mood = useTranslations('diary.mood');
  const locale = useLocale();
  const format = (day: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(
      new Date(`${day}T00:00:00Z`),
    );
  const when = (start: string) =>
    scale === 'day'
      ? format(start, { dateStyle: 'full' })
      : scale === 'week'
        ? t('weekOf', { date: format(start, { dateStyle: 'long' }) })
        : format(start, { month: 'long', year: 'numeric' });

  return (start: string, point?: MapPoint) => {
    const date = when(start);
    if (!point) return t('cell.none', { date });
    const base =
      point.userMood && point.aiMood
        ? t('cell.both', { date, user: mood(point.userMood), ai: mood(point.aiMood) })
        : point.userMood
          ? t('cell.user', { date, user: mood(point.userMood) })
          : point.aiMood
            ? t('cell.ai', { date, ai: mood(point.aiMood) })
            : t('cell.plain', { date });
    return point.disagree ? `${base} ${t('differ')}` : base;
  };
}

'use client';

import { useTranslations } from 'next-intl';
import { filledStyle, hatchedStyle } from './mood-style';

export function MapLegend() {
  const t = useTranslations('diary.map.legend');
  return (
    <ul className="grid gap-2 text-sm text-muted-foreground">
      <li className="flex items-center gap-2">
        <span
          aria-hidden
          style={filledStyle('good')}
          className="size-4 shrink-0 rounded-full border-2 border-ink"
        />
        {t('user')}
      </li>
      <li className="flex items-center gap-2">
        <span
          aria-hidden
          style={hatchedStyle('good')}
          className="size-4 shrink-0 rounded-full border-2"
        />
        {t('ai')}
      </li>
      <li className="flex items-center gap-2">
        <span aria-hidden className="size-2 shrink-0 rounded-full bg-foreground" />
        {t('differ')}
      </li>
    </ul>
  );
}

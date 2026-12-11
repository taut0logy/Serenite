'use client';

import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

export function ThemeFilter({
  themes,
  value,
  onChange,
}: {
  themes: string[];
  value: string | null;
  onChange: (theme: string | null) => void;
}) {
  const t = useTranslations('diary.map');
  if (themes.length === 0) return null;
  return (
    <div role="group" aria-label={t('themes')} className="flex flex-wrap gap-2">
      {themes.map((theme) => (
        <button
          key={theme}
          type="button"
          aria-pressed={value === theme}
          onClick={() => onChange(value === theme ? null : theme)}
          className={cn(
            'min-h-touch max-w-full rounded-sm border-2 px-4 py-2 text-sm break-words outline-none focus-visible:focus-ring',
            value === theme
              ? 'border-foreground bg-accent font-semibold text-accent-foreground'
              : 'border-border bg-card hover:border-foreground',
          )}
        >
          {theme}
        </button>
      ))}
    </div>
  );
}

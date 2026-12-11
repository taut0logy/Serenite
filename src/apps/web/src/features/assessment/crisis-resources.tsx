'use client';

import { dialable } from '@serenite/crisis';
import { useLocale, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { fallbackId } from '@/features/crisis/crisis-source';
import { useCrisisEntries } from '@/features/crisis/use-crisis-entries';

export function CrisisResources() {
  const t = useTranslations('assessment.crisis');
  const locale = useLocale() === 'bn' ? 'bn' : 'en';
  return (
    <ul className="grid gap-3">
      {useCrisisEntries().map((e) => {
        const own = fallbackId(e);
        const name = own ? t(`fallback.${own}.name`) : e.name[locale];
        const hours = own ? t(`fallback.${own}.hours`) : e.hours;
        const note = own ? t(`fallback.${own}.purpose`) : e.note?.[locale];
        return (
          <li key={e.id} className="grid gap-2 rounded-lg border-2 border-border bg-card p-3">
            <p className="font-medium">{name}</p>
            {note && <p className="text-sm text-muted-foreground">{note}</p>}
            {hours && <p className="text-sm">{hours}</p>}
            <Button asChild variant="outline" size="lg" className="justify-self-start">
              <a href={`tel:${dialable(e.number)}`}>{t('call', { number: e.number })}</a>
            </Button>
          </li>
        );
      })}
    </ul>
  );
}

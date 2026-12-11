'use client';

import { dialable } from '@serenite/crisis';
import { useLocale, useTranslations } from 'next-intl';
import { PhoneIcon } from 'lucide-react';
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
          <li
            key={e.id}
            className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-lg border-2 border-border bg-card p-4"
          >
            <div className="grid min-w-0 flex-1 basis-56 gap-1">
              <p className="font-bold">{name}</p>
              {note && <p className="text-sm text-muted-foreground">{note}</p>}
              {hours && <p className="text-sm">{hours}</p>}
            </div>
            <Button asChild variant="destructive" size="lg">
              <a href={`tel:${dialable(e.number)}`}>
                <PhoneIcon aria-hidden />
                {t('call', { number: e.number })}
              </a>
            </Button>
          </li>
        );
      })}
    </ul>
  );
}

'use client';

import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';
import { Avatar } from './avatar';
import { VOICES, type Voice } from './voices';

export function CompanionChoice({
  value,
  onChange,
  disabled = false,
}: {
  value: Voice;
  onChange: (voice: Voice) => void;
  disabled?: boolean;
}) {
  const t = useTranslations('companion');
  return (
    <fieldset className="grid gap-2" disabled={disabled}>
      <legend className="mb-2 text-sm font-medium">{t('persona.voice')}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {VOICES.map((id) => (
          <label
            key={id}
            className={cn(
              'flex cursor-pointer items-center gap-3 rounded-lg border-2 border-border p-3 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
              value === id && 'border-foreground bg-accent text-accent-foreground riso-shadow',
            )}
          >
            <input
              type="radio"
              name="voice"
              value={id}
              checked={value === id}
              onChange={() => onChange(id)}
              className="sr-only"
            />
            <div aria-hidden>
              <Avatar voice={id} expression="warm" label="" />
            </div>
            <span className="grid min-w-0 gap-1">
              <span className="font-medium break-words">{t(`persona.voiceNames.${id}`)}</span>
              <span className="text-sm break-words text-muted-foreground">
                {t(`persona.voices.${id}`)}
              </span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

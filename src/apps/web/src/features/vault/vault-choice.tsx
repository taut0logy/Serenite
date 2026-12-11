'use client';

import { KeyRoundIcon, LockKeyholeIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type VaultMode = 'managed' | 'passphrase';
const MODES = [
  { mode: 'managed', icon: KeyRoundIcon, tone: 'bg-teal' },
  { mode: 'passphrase', icon: LockKeyholeIcon, tone: 'bg-pink' },
] as const;

export function VaultChoice({
  pending,
  onContinue,
}: {
  pending: boolean;
  onContinue: (mode: VaultMode) => void;
}) {
  const t = useTranslations('vault');
  const [mode, setMode] = useState<VaultMode | null>(null);
  return (
    <form
      method="post"
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (mode) onContinue(mode);
      }}
    >
      <fieldset className="grid min-w-0 gap-3 sm:grid-cols-2">
        <legend className="mb-3 font-semibold">{t('legend')}</legend>
        {MODES.map(({ mode: option, icon: Icon, tone }) => (
          <label
            key={option}
            className={cn(
              'group relative grid cursor-pointer content-start gap-3 rounded-lg border-2 border-foreground bg-card p-5 text-card-foreground transition-[transform,box-shadow] hover:-translate-y-0.5',
              'has-checked:border-ink has-checked:bg-sun has-checked:text-ink has-checked:riso-shadow has-focus-visible:focus-ring',
            )}
          >
            <input
              type="radio"
              name="mode"
              value={option}
              checked={mode === option}
              onChange={() => setMode(option)}
              className="sr-only"
            />
            <span className="flex items-start justify-between gap-3">
              <span
                aria-hidden
                className={cn(
                  'grid size-11 place-items-center rounded-sm border-2 border-ink text-ink',
                  tone,
                )}
              >
                <Icon className="size-5" />
              </span>
              <span
                aria-hidden
                className="grid size-6 place-items-center rounded-full border-2 border-current after:size-2.5 after:rounded-full after:bg-current after:opacity-0 group-has-checked:after:opacity-100"
              />
            </span>
            <span className="font-display text-lg font-black [font-stretch:110%]">
              {t(`${option}.title`)}
            </span>
            <span className="text-sm text-muted-foreground group-has-checked:text-ink/80">
              {t(`${option}.body`)}
            </span>
          </label>
        ))}
      </fieldset>
      <Button type="submit" className="justify-self-start" disabled={!mode || pending}>
        {t('continue')}
      </Button>
    </form>
  );
}

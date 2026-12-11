'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type VaultMode = 'managed' | 'passphrase';
const MODES: VaultMode[] = ['managed', 'passphrase'];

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
        <legend className="mb-3 text-sm font-medium">{t('legend')}</legend>
        {MODES.map((option) => (
          <label
            key={option}
            className={cn(
              'relative grid cursor-pointer content-start gap-2 rounded-lg border-2 border-border bg-card p-4 text-card-foreground',
              'has-checked:border-foreground has-checked:bg-accent has-checked:text-accent-foreground has-focus-visible:focus-ring',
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
            <span className="font-medium">{t(`${option}.title`)}</span>
            <span className="text-sm text-muted-foreground">{t(`${option}.body`)}</span>
          </label>
        ))}
      </fieldset>
      <Button type="submit" className="justify-self-start" disabled={!mode || pending}>
        {t('continue')}
      </Button>
    </form>
  );
}

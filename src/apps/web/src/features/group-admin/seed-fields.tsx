'use client';

import { DOMAINS } from '@serenite/assessment-banks';
import { useTranslations } from 'next-intl';
import { useFormContext, useWatch } from 'react-hook-form';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { TextField } from '@/features/auth/text-field';
import { SEED_RANGE } from './schemas';

const ZERO = Object.fromEntries(DOMAINS.map((d) => [d, '0']));

export function SeedFields({ optional }: { optional?: boolean }) {
  const t = useTranslations('groupAdmin.form.seed');
  const domains = useTranslations('results.domains');
  const { control, setValue, clearErrors } = useFormContext();
  const seed: unknown = useWatch({ control, name: 'seed' });
  const replace = !optional || seed !== undefined;

  const toggle = (on: boolean) => {
    clearErrors('seed');
    setValue('seed', on ? ZERO : undefined, { shouldDirty: true });
  };

  return (
    <fieldset className="grid gap-3 rounded-lg border-2 border-border bg-card p-4">
      <legend className="px-1 font-medium">{t('title')}</legend>
      <p className="text-sm text-muted-foreground">{t('explain', SEED_RANGE)}</p>
      {optional && (
        <div className="flex min-h-touch items-center gap-3">
          <Checkbox
            id="replace-seed"
            checked={replace}
            onCheckedChange={(v) => toggle(v === true)}
          />
          <Label htmlFor="replace-seed" className="flex-1 py-2">
            {t('replace')}
          </Label>
        </div>
      )}
      {replace && (
        <div className="grid gap-4 sm:grid-cols-2">
          {DOMAINS.map((d) => (
            <TextField
              key={d}
              name={`seed.${d}`}
              label={domains(d)}
              type="number"
              step="any"
              min={SEED_RANGE.min}
              max={SEED_RANGE.max}
            />
          ))}
        </div>
      )}
    </fieldset>
  );
}

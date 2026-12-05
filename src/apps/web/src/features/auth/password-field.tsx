'use client';

import { EyeIcon, EyeOffIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { passwordStrength, type Strength } from './password-strength';

const LABELS = ['tooShort', 'fair', 'good', 'strong'] as const;

function StrengthMeter({ level }: { level: Strength }) {
  const t = useTranslations('auth.strength');
  return (
    <span className="flex items-center gap-2">
      <span className="flex flex-1 gap-1" aria-hidden>
        {[1, 2, 3].map((step) => (
          <span
            key={step}
            className={cn('h-meter flex-1 rounded-full', step <= level ? 'bg-primary' : 'bg-muted')}
          />
        ))}
      </span>
      <span className={cn(level === 0 && 'text-destructive')}>{t(LABELS[level])}</span>
    </span>
  );
}

export function PasswordField({
  name,
  label,
  autoComplete,
  hint,
}: {
  name: string;
  label: string;
  autoComplete: 'new-password' | 'current-password';
  hint?: string;
}) {
  const t = useTranslations('auth.common');
  const { control } = useFormContext();
  const [visible, setVisible] = useState(false);
  const value = String((useWatch({ control, name }) as string | undefined) ?? '');
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <div className="relative">
            <FormControl>
              <Input
                {...field}
                type={visible ? 'text' : 'password'}
                autoComplete={autoComplete}
                autoCapitalize="none"
                spellCheck={false}
                className="pe-touch"
              />
            </FormControl>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="absolute inset-y-0 end-0"
              aria-label={visible ? t('hidePassword') : t('showPassword')}
              aria-pressed={visible}
              onClick={() => setVisible((v) => !v)}
            >
              {visible ? <EyeOffIcon aria-hidden /> : <EyeIcon aria-hidden />}
            </Button>
          </div>
          {hint && (
            <FormDescription className="grid gap-2">
              <span>{hint}</span>
              {value && <StrengthMeter level={passwordStrength(value)} />}
            </FormDescription>
          )}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

'use client';

import { useId } from 'react';
import { useTranslations } from 'next-intl';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { FormState } from './preferences-form-state';

export function QuietHoursFields({
  value,
  timeZone,
  onChange,
}: {
  value: FormState['quiet'];
  timeZone: string;
  onChange: (next: FormState['quiet']) => void;
}) {
  const t = useTranslations('notifications.settings.quiet');
  const id = useId();
  const time = (field: 'start' | 'end') => (
    <div className="grid min-w-0 gap-1.5">
      <Label htmlFor={`${id}-${field}`}>{t(field)}</Label>
      <Input
        id={`${id}-${field}`}
        type="time"
        value={value[field]}
        onChange={(e) => onChange({ ...value, [field]: e.target.value })}
      />
    </div>
  );
  return (
    <div className="grid gap-3">
      <div className="flex items-center gap-2">
        <Checkbox
          id={`${id}-on`}
          checked={value.on}
          onCheckedChange={(on) => onChange({ ...value, on: on === true })}
        />
        <Label htmlFor={`${id}-on`}>{t('on')}</Label>
      </div>
      {value.on && (
        <div className="grid grid-cols-2 gap-3">
          {time('start')}
          {time('end')}
        </div>
      )}
      <p className="text-sm text-muted-foreground">{t('zone', { zone: timeZone })}</p>
    </div>
  );
}

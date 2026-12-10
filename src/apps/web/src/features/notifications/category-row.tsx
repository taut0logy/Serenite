'use client';

import { useId } from 'react';
import { useTranslations } from 'next-intl';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import type { Category, Channels } from './preferences-form-state';

export function CategoryRow({
  category,
  value,
  onChange,
}: {
  category: Category;
  value: Channels;
  onChange: (next: Channels) => void;
}) {
  const t = useTranslations('notifications.settings');
  const id = useId();
  const staff = category === 'staff';
  const emailOnly = category === 'announcements';
  const box = (channel: 'email' | 'push') => (
    <div className="flex items-center gap-2">
      <Checkbox
        id={`${id}-${channel}`}
        checked={(staff && channel === 'email') || value[channel]}
        disabled={staff && channel === 'email'}
        onCheckedChange={(on) => onChange({ ...value, [channel]: on === true })}
      />
      <Label htmlFor={`${id}-${channel}`}>{t(`channel.${channel}`)}</Label>
    </div>
  );
  return (
    <fieldset className="grid min-w-0 gap-2 border-b pb-4 last:border-b-0 last:pb-0">
      <legend className="float-left w-full font-medium">{t(`categories.${category}.title`)}</legend>
      <p className="text-sm text-muted-foreground">{t(`categories.${category}.description`)}</p>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        {box('email')}
        {!emailOnly && box('push')}
      </div>
      {staff && <p className="text-sm text-muted-foreground">{t('staffEmailLocked')}</p>}
    </fieldset>
  );
}

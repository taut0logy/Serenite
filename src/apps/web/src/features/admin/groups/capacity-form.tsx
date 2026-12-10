'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { Group } from '@/features/group-admin/admin-api';
import { useAdminAction } from '../use-admin-action';
import { CAPACITY_MAX, CAPACITY_MIN, capacityValid } from './capacity';
import { membersApi } from './members-api';

export function CapacityForm({ group, onChanged }: { group: Group; onChanged: () => void }) {
  const t = useTranslations('admin.members.capacity');
  const act = useAdminAction();
  const [capacity, setCapacity] = useState(String(group.capacity));
  const [waitlist, setWaitlist] = useState(group.waitlist);
  const [error, setError] = useState<string | null>(null);
  const valid = capacityValid(capacity);

  const save = async () =>
    setError(
      await act(
        'capacity',
        (key) => membersApi.capacity(group.id, key, Number(capacity), waitlist),
        onChanged,
      ),
    );

  return (
    <section className="grid gap-3" aria-labelledby="capacity-title">
      <h2 id="capacity-title" className="text-lg font-semibold">
        {t('title')}
      </h2>
      <div className="grid max-w-xs gap-1.5">
        <Label htmlFor="capacity-value">{t('label')}</Label>
        <Input
          id="capacity-value"
          type="number"
          inputMode="numeric"
          min={CAPACITY_MIN}
          max={CAPACITY_MAX}
          value={capacity}
          aria-invalid={!valid || undefined}
          onChange={(e) => setCapacity(e.target.value)}
        />
        {!valid && (
          <p className="text-sm text-destructive">
            {t('invalid', { min: CAPACITY_MIN, max: CAPACITY_MAX })}
          </p>
        )}
      </div>
      <div className="flex items-start gap-2">
        <Checkbox
          id="capacity-waitlist"
          checked={waitlist}
          onCheckedChange={(v) => setWaitlist(v === true)}
        />
        <Label htmlFor="capacity-waitlist" className="leading-snug">
          {t('waitlist')}
        </Label>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button className="justify-self-start" disabled={!valid} onClick={() => void save()}>
        {t('save')}
      </Button>
    </section>
  );
}

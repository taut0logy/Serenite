'use client';

import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { attempt, moveOccurrence, type Occurrence } from './admin-api';
import { ConfirmDialog } from './confirm-dialog';
import { problemCode, useGroupProblem } from './use-group-problem';
import { zonedFields, zonedInstant } from './zoned-time';

export function MoveDialog({
  occurrence,
  timeZone,
  onClose,
  onChanged,
}: {
  occurrence: Occurrence;
  timeZone: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const t = useTranslations('groupAdmin.move');
  const problem = useGroupProblem();
  const start = new Date(occurrence.startsAt);
  const length = new Date(occurrence.endsAt).getTime() - start.getTime();
  const initial = zonedFields(start, timeZone);
  const [date, setDate] = useState(initial.date);
  const [time, setTime] = useState(initial.time);

  const confirm = async (): Promise<string | null> => {
    if (!date || !time) return t('required');
    const startsAt = zonedInstant(date, time, timeZone);
    if (startsAt <= new Date()) return t('future');
    const result = await attempt(() =>
      moveOccurrence(occurrence.id, startsAt, new Date(startsAt.getTime() + length)),
    );
    if ('data' in result) {
      onChanged();
      return null;
    }
    if (problemCode(result.error) === 'occurrence.past') {
      toast.error(problem(result.error));
      onChanged();
      return null;
    }
    return problem(result.error);
  };

  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t('title')}
      confirmLabel={t('confirm')}
      onConfirm={confirm}
    >
      <p>{t('body', { timezone: timeZone })}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="move-date">{t('date')}</Label>
          <Input
            id="move-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="move-time">{t('time')}</Label>
          <Input
            id="move-time"
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
          />
        </div>
      </div>
    </ConfirmDialog>
  );
}

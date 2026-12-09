'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import type { Bytes } from '@serenite/crypto';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { CrisisNote } from './crisis-note';
import { addDays, localToday } from './dates';
import { diaryApi } from './diary-api';
import { DayView } from './day-view';
import { maintain } from './maintain';
import { useDay } from './use-day';

export function DiaryBoard({ userId, vaultKey }: { userId: string; vaultKey: Bytes }) {
  const t = useTranslations('diary');
  const locale = useLocale();
  const today = localToday();
  const [day, setDay] = useState(today);
  const [concern, setConcern] = useState(false);
  const [asking, setAsking] = useState<string | null>(null);
  const dirty = useRef(new Set<string>());
  const data = useDay(userId, vaultKey, day);
  const { reload } = data;

  useEffect(() => {
    let stop = false;
    void maintain({
      api: diaryApi,
      key: vaultKey,
      userId,
      today: localToday(),
      locale,
      onConcern: () => setConcern(true),
      onSaved: () => void reload(),
      cancelled: () => stop,
    }).catch(() => undefined);
    return () => {
      stop = true;
    };
  }, []);

  const go = (next: string) => {
    if (next === day) return;
    if (dirty.current.size > 0) setAsking(next);
    else setDay(next);
  };

  const heading = new Intl.DateTimeFormat(locale, { dateStyle: 'full', timeZone: 'UTC' }).format(
    new Date(`${day}T00:00:00Z`),
  );

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end gap-3">
        <div className="grid min-w-0 flex-1 gap-2">
          <Label htmlFor="diary-day">{t('day')}</Label>
          <Input
            id="diary-day"
            type="date"
            value={day}
            max={today}
            onChange={(e) => e.target.value && go(e.target.value <= today ? e.target.value : today)}
          />
        </div>
        <Button variant="outline" size="lg" onClick={() => go(addDays(day, -1))}>
          {t('previous')}
        </Button>
        <Button
          variant="outline"
          size="lg"
          disabled={day >= today}
          onClick={() => go(addDays(day, 1))}
        >
          {t('next')}
        </Button>
      </div>
      <h2 className="text-lg font-semibold break-words">{heading}</h2>
      {concern && <CrisisNote onDismiss={() => setConcern(false)} />}
      <DayView
        userId={userId}
        vaultKey={vaultKey}
        day={day}
        data={data}
        onDirtyChange={(id, on) => dirty.current[on ? 'add' : 'delete'](id)}
        onSaved={(saved) => saved?.concern && setConcern(true)}
      />
      <Dialog open={asking !== null} onOpenChange={(open) => !open && setAsking(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('leave.title')}</DialogTitle>
            <DialogDescription>{t('leave.body')}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button size="lg" autoFocus onClick={() => setAsking(null)}>
              {t('leave.keep')}
            </Button>
            <Button
              variant="outline"
              size="lg"
              onClick={() => {
                if (asking) setDay(asking);
                setAsking(null);
              }}
            >
              {t('leave.discard')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

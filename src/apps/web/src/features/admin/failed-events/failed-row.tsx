'use client';

import { useFormatter, useNow, useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ReasonDialog } from '../reason-dialog';
import { useAdminAction } from '../use-admin-action';
import { failedApi, type FailedEvent } from './failed-api';

export function FailedRow({ event, onChanged }: { event: FailedEvent; onChanged: () => void }) {
  const t = useTranslations('admin.failed');
  const format = useFormatter();
  const now = useNow();
  const act = useAdminAction();
  const [asking, setAsking] = useState<'retry' | 'discard' | null>(null);
  const age = format.relativeTime(new Date(Date.now() - event.ageSeconds * 1000), now);

  const confirm = (reason: string) =>
    act(
      asking ?? 'retry',
      (key) => failedApi[asking ?? 'retry'](event.seq, key, reason),
      onChanged,
    );

  return (
    <li className="grid gap-2 rounded-lg border-2 border-border bg-card p-3 text-sm">
      <p className="break-all font-medium">
        {event.service} / {event.consumer}
      </p>
      <p className="break-all">{event.type}</p>
      <p className="break-all text-muted-foreground">{t('subject', { id: event.subjectId })}</p>
      <p className="break-all text-muted-foreground">{t('error', { error: event.error })}</p>
      <p className="text-muted-foreground">
        {age}
        {event.attempts !== null && ` - ${t('attempts', { count: event.attempts })}`}
      </p>
      <p className="break-all text-muted-foreground">
        {t('keys', { keys: event.keys.join(', ') })}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        {event.retryable ? (
          <Button onClick={() => setAsking('retry')}>{t('retry.label')}</Button>
        ) : (
          <p className="text-muted-foreground">{t('notRetryable')}</p>
        )}
        <Button variant="outline" onClick={() => setAsking('discard')}>
          {t('discard.label')}
        </Button>
      </div>
      {asking && (
        <ReasonDialog
          open
          onOpenChange={(open) => !open && setAsking(null)}
          title={t(`${asking}.title`)}
          confirmLabel={t(`${asking}.label`)}
          destructive={asking === 'discard'}
          onConfirm={confirm}
        >
          <p>{t(`${asking}.body`)}</p>
        </ReasonDialog>
      )}
    </li>
  );
}

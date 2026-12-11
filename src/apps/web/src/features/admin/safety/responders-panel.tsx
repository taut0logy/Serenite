'use client';

import { useTranslations } from 'next-intl';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useWhen } from '../use-when';
import type { Responders } from './safety-api';
import { EmptyNote } from '@/components/empty-note';

export function RespondersPanel({ data }: { data: Responders }) {
  const t = useTranslations('admin.safety.responders');
  const when = useWhen();
  return (
    <section className="grid gap-3" aria-labelledby="responders-title">
      <h2 id="responders-title" className="section-title">
        {t('title')}
      </h2>
      {data.fewerThanTwo && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{t('fewer')}</AlertDescription>
        </Alert>
      )}
      {data.responders.length === 0 && <EmptyNote>{t('empty')}</EmptyNote>}
      <ul className="grid gap-2">
        {data.responders.map((r) => (
          <li
            key={r.userId}
            className="grid gap-1 rounded-lg border-2 border-border bg-card p-3 text-sm"
          >
            <p className="break-words font-medium">{r.name}</p>
            <p>
              {t('push', { state: r.push ? 'yes' : 'no' })} -{' '}
              {t('email', { state: r.email ? 'yes' : 'no' })}
            </p>
            <p className="text-muted-foreground">
              {r.lastActiveAt ? t('lastActive', { when: when(r.lastActiveAt) }) : t('neverActive')}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

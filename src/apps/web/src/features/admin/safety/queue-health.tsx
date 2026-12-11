'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { AssignDialog } from './assign-dialog';
import { queueRows } from './queue-rows';
import type { QueueHealth as Health, Responders } from './safety-api';
import { EmptyNote } from '@/components/empty-note';

export function QueueHealth({
  health,
  responders,
  onChanged,
}: {
  health: Health;
  responders: Responders['responders'];
  onChanged: () => void;
}) {
  const t = useTranslations('admin.safety.queue');
  const [assigning, setAssigning] = useState<string | null>(null);
  const rows = queueRows(health);
  return (
    <section className="grid gap-3" aria-labelledby="queue-title">
      <h2 id="queue-title" className="section-title">
        {t('title')}
      </h2>
      <p className="text-muted-foreground">{t('unassigned', { count: health.unassigned })}</p>
      {rows.length === 0 && <EmptyNote>{t('empty')}</EmptyNote>}
      <ul className="grid gap-2">
        {rows.map((row) => (
          <li
            key={row.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border-2 border-border bg-card p-3 text-sm"
          >
            <div className="grid min-w-0 gap-1">
              <p className="font-medium">
                {t(`reason.${row.reason}`)}
                {row.levelWord && ` - ${t(`level.${row.levelWord}`)}`}
              </p>
              <p className="text-muted-foreground">
                {t(`age.${row.ageBand}`)} - {t(row.assigned ? 'assigned' : 'waiting')}
              </p>
            </div>
            <Button variant="outline" onClick={() => setAssigning(row.id)}>
              {t(row.assigned ? 'reassign' : 'assign')}
            </Button>
          </li>
        ))}
      </ul>
      {assigning && (
        <AssignDialog
          threadId={assigning}
          responders={responders}
          onClose={() => setAssigning(null)}
          onDone={onChanged}
        />
      )}
    </section>
  );
}

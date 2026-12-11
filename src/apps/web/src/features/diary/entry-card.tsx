'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { DeleteEntryDialog } from './delete-entry-dialog';
import type { DayEntry } from './use-day';
import { MoodFace } from './mood-picker';
import { RecordView } from './record-view';

export function EntryCard({
  entry,
  onEdit,
  onChanged,
}: {
  entry: DayEntry;
  onEdit: () => void;
  onChanged: () => void;
}) {
  const t = useTranslations('diary');
  const mood = entry.body?.mood ?? entry.record?.mood ?? null;
  const guessed = !entry.body?.mood && !!mood;
  return (
    <article className="grid gap-3 rounded-lg border-2 border-border bg-card p-4">
      {entry.body ? (
        <p className="break-words whitespace-pre-wrap">{entry.body.text}</p>
      ) : (
        <p role="alert">{t('entry.unreadable')}</p>
      )}
      {mood && (
        <p className="flex items-center gap-2 text-sm">
          <MoodFace mood={mood} className="size-5" />
          <span>{t(`mood.${mood}`)}</span>
          {guessed && <span className="text-muted-foreground">{t('entry.guessed')}</span>}
        </p>
      )}
      {entry.record ? (
        <RecordView record={entry.record} />
      ) : (
        entry.body && <p className="text-sm text-muted-foreground">{t('entry.recordPending')}</p>
      )}
      <div className="flex flex-wrap gap-3">
        {entry.body && (
          <Button variant="outline" onClick={onEdit}>
            {t('entry.edit')}
          </Button>
        )}
        <DeleteEntryDialog id={entry.id} revision={entry.revision} onDone={onChanged} />
      </div>
    </article>
  );
}

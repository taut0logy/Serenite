'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { DeleteEntryDialog } from './delete-entry-dialog';
import type { DayEntry } from './use-day';
import { MoodFace } from './mood-picker';
import { RecordView } from './record-view';
import { filledStyle } from './mood-style';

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
    <article className="relative grid gap-3 overflow-hidden rounded-lg border-2 border-foreground bg-card p-4 pl-6 sm:p-5 sm:pl-7">
      <span
        aria-hidden
        style={mood ? filledStyle(mood) : undefined}
        className="halftone absolute inset-y-0 left-0 w-2.5 border-r-2 border-foreground bg-muted"
      />
      {entry.body ? (
        <p className="break-words whitespace-pre-wrap">{entry.body.text}</p>
      ) : (
        <p role="alert" className="error-text">
          {t('entry.unreadable')}
        </p>
      )}
      {mood && (
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <span
            style={filledStyle(mood)}
            className="grid size-7 place-items-center rounded-sm border-2 border-ink text-ink"
          >
            <MoodFace mood={mood} className="size-4" />
          </span>
          <span className="font-semibold">{t(`mood.${mood}`)}</span>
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

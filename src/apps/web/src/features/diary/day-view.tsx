'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { Bytes } from '@serenite/crypto';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { EntryCard } from './entry-card';
import { EntryEditor, type Saved } from './entry-editor';
import type { useDay } from './use-day';
import { EmptyNote } from '@/components/empty-note';

export function DayView({
  userId,
  vaultKey,
  day,
  data,
  onSaved,
  onDirtyChange,
}: {
  userId: string;
  vaultKey: Bytes;
  day: string;
  data: ReturnType<typeof useDay>;
  onSaved: (saved: Saved | null) => void;
  onDirtyChange: (id: string, dirty: boolean) => void;
}) {
  const t = useTranslations('diary');
  const [editing, setEditing] = useState<string | null>(null);
  const [fresh, setFresh] = useState(() => crypto.randomUUID());
  const { entries, status, reload } = data;

  const refresh = () => {
    setEditing(null);
    void reload();
  };
  const savedEdit = (saved: Saved | null) => {
    onSaved(saved);
    refresh();
  };
  const savedNew = (saved: Saved | null) => {
    setFresh(crypto.randomUUID());
    savedEdit(saved);
  };

  return (
    <div className="grid gap-6">
      <EntryEditor
        key={`${day}-${fresh}`}
        userId={userId}
        vaultKey={vaultKey}
        day={day}
        entryId={fresh}
        revision={null}
        initial={{ text: '', mood: null }}
        onDone={savedNew}
        onDirtyChange={(d) => onDirtyChange(fresh, d)}
      />
      {status === 'loading' && <LoadingStatus />}
      {status === 'failed' && (
        <LoadFailed message={t('loadFailed')} onRetry={() => void reload()} />
      )}
      {status === 'ready' && entries.length === 0 && <EmptyNote>{t('empty')}</EmptyNote>}
      {status === 'ready' &&
        entries.map((entry) =>
          editing === entry.id && entry.body ? (
            <EntryEditor
              key={entry.id}
              userId={userId}
              vaultKey={vaultKey}
              day={day}
              entryId={entry.id}
              revision={entry.revision}
              initial={entry.body}
              onDone={savedEdit}
              onCancel={() => setEditing(null)}
              onDirtyChange={(d) => onDirtyChange(entry.id, d)}
            />
          ) : (
            <EntryCard
              key={entry.id}
              entry={entry}
              onEdit={() => setEditing(entry.id)}
              onChanged={refresh}
            />
          ),
        )}
    </div>
  );
}

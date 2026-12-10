'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useAdminAction } from '../use-admin-action';
import { crisisApi } from './crisis-api';
import { EntryFields } from './entry-fields';
import {
  MAX_ENTRIES,
  blankEntry,
  entryIssues,
  listIssue,
  toBody,
  type EntryDraft,
} from './entry-form';

export function DraftEditor({
  initial,
  onSaved,
  onCancel,
}: {
  initial: EntryDraft[];
  onSaved: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations('admin.crisis');
  const act = useAdminAction();
  const [drafts, setDrafts] = useState(initial);
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const blocked = listIssue(drafts);
  const invalid = drafts.some((d) => entryIssues(d).length > 0);

  const save = async () => {
    setAttempted(true);
    if (invalid || blocked) return;
    setPending(true);
    setError(await act('draft', (key) => crisisApi.draft(key, toBody(drafts)), onSaved));
    setPending(false);
  };

  return (
    <section className="grid gap-4" aria-labelledby="draft-title">
      <h2 id="draft-title" className="text-lg font-semibold">
        {t('draft.title')}
      </h2>
      <p className="text-muted-foreground">{t('draft.hint')}</p>
      {drafts.map((d, i) => (
        <EntryFields
          key={i}
          index={i}
          draft={d}
          issues={attempted ? entryIssues(d) : []}
          onChange={(next) => setDrafts(drafts.map((x, j) => (j === i ? next : x)))}
          onRemove={() => setDrafts(drafts.filter((_, j) => j !== i))}
        />
      ))}
      <Button
        variant="outline"
        className="justify-self-start"
        disabled={drafts.length >= MAX_ENTRIES}
        onClick={() => setDrafts([...drafts, blankEntry()])}
      >
        {t('draft.add')}
      </Button>
      {(attempted && blocked) || error ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error ?? t(`listIssues.${blocked ?? 'empty'}`)}</AlertDescription>
        </Alert>
      ) : null}
      <div className="flex flex-wrap gap-3">
        <Button disabled={pending} onClick={() => void save()}>
          {t('draft.save')}
        </Button>
        <Button variant="outline" disabled={pending} onClick={onCancel}>
          {t('draft.discard')}
        </Button>
      </div>
    </section>
  );
}

'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import type { Bytes } from '@serenite/crypto';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { signInUrl } from '@/features/auth/sign-in-redirect';
import { useProblemMessage } from '@/features/auth/use-problem-message';
import { ApiProblem } from '@/features/vault/api-problem';
import { BlankPrompt } from './blank-prompt';
import { diaryApi } from './diary-api';
import type { EntryBody, Mood } from './diary-codec';
import { localToday } from './dates';
import { MoodPicker } from './mood-picker';
import { saveEntry, type SaveResult } from './save-entry';

export interface Saved {
  concern: boolean;
  recordPending: boolean;
}

type Conflict = Extract<SaveResult, { kind: 'conflict' }>;

export function EntryEditor({
  userId,
  vaultKey,
  day,
  entryId,
  revision,
  initial,
  onDone,
  onCancel,
  onDirtyChange,
}: {
  userId: string;
  vaultKey: Bytes;
  day: string;
  entryId: string;
  revision: number | null;
  initial: EntryBody;
  onDone: (saved: Saved | null) => void;
  onCancel?: () => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const t = useTranslations('diary.editor');
  const problem = useProblemMessage();
  const locale = useLocale();
  const [text, setText] = useState(initial.text);
  const [mood, setMood] = useState<Mood | null>(initial.mood);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const base = useRef(revision);
  const dirty = text !== initial.text || mood !== initial.mood;

  useEffect(() => {
    onDirtyChange?.(dirty);
    return () => onDirtyChange?.(false);
  }, [dirty]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const save = async () => {
    setSaving(true);
    setFailure(null);
    setExpired(false);
    try {
      const result = await saveEntry({
        api: diaryApi,
        key: vaultKey,
        userId,
        entryId,
        day,
        text: text.trim(),
        mood,
        revision: base.current,
        today: localToday(),
        locale,
      });
      if (result.kind === 'saved') onDone(result);
      else setConflict(result);
    } catch (cause) {
      if (cause instanceof ApiProblem && cause.status === 401) setExpired(true);
      else setFailure(problem(cause));
    }
    setSaving(false);
  };

  const keepMine = () => {
    base.current = conflict?.revision ?? null;
    setConflict(null);
    void save();
  };

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div className="grid gap-2">
        <Label htmlFor={`diary-text-${entryId}`}>{t('label')}</Label>
        {text === '' && !onCancel && <BlankPrompt day={day} />}
        <Textarea
          id={`diary-text-${entryId}`}
          value={text}
          maxLength={20000}
          disabled={saving}
          className="min-h-40"
          onChange={(e) => setText(e.target.value)}
        />
      </div>
      <div className="grid gap-2">
        <p className="text-sm font-medium">{t('mood')}</p>
        <MoodPicker value={mood} onChange={setMood} disabled={saving} />
      </div>
      {expired && (
        <Alert>
          <AlertDescription className="grid gap-3">
            <p>{t('expired')}</p>
            <Button asChild variant="outline" className="justify-self-start">
              <a
                href={`${signInUrl(location.pathname, location.search)}&expired=1`}
                target="_blank"
                rel="noopener"
              >
                {t('signIn')}
              </a>
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {failure && (
        <p role="alert" className="text-destructive">
          {failure}
        </p>
      )}
      {conflict && (
        <Alert role="alert">
          <AlertDescription className="grid gap-3">
            <p className="font-medium">{t('conflict.title')}</p>
            <p>{conflict.theirs ? t('conflict.body') : t('conflict.gone')}</p>
            {conflict.theirs && (
              <p className="rounded-md border p-3 break-words whitespace-pre-wrap">
                {conflict.theirs.text}
              </p>
            )}
            <div className="flex flex-wrap gap-3">
              <Button type="button" size="lg" onClick={keepMine}>
                {t('conflict.keepMine')}
              </Button>
              <Button type="button" variant="outline" size="lg" onClick={() => onDone(null)}>
                {t('conflict.useSaved')}
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      )}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="lg" disabled={saving || text.trim() === '' || !!conflict}>
          {saving ? t('saving') : expired || failure ? t('retry') : t('save')}
        </Button>
        {onCancel && (
          <Button type="button" variant="outline" size="lg" disabled={saving} onClick={onCancel}>
            {t('cancel')}
          </Button>
        )}
      </div>
    </form>
  );
}

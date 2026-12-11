'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import type { Bytes } from '@serenite/crypto';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { useProblemMessage } from '@/features/auth/use-problem-message';
import { ApiProblem } from '@/features/vault/api-problem';
import { localToday } from '../diary/dates';
import { ExpiredNotice } from '../diary/expired-notice';
import { companionApi } from './companion-api';
import { KINDS, sealNotebook, type Note, type NoteKind, type Notebook } from './companion-codec';
import { EmptyNote } from '@/components/empty-note';

const status = (e: unknown) => (e instanceof ApiProblem ? e.status : null);

export function NotebookEditor({
  userId,
  vaultKey,
  initial,
  revision,
  onSaved,
  onReload,
}: {
  userId: string;
  vaultKey: Bytes;
  initial: Notebook;
  revision: number | null;
  onSaved: (book: Notebook, revision: number) => void;
  onReload: () => void;
}) {
  const t = useTranslations('companion.notebook');
  const problem = useProblemMessage();
  const [notes, setNotes] = useState(initial.notes);
  const [kind, setKind] = useState<NoteKind>('person');
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);
  const [changed, setChanged] = useState(false);
  const base = useRef(revision);
  const dirty = JSON.stringify(notes) !== JSON.stringify(initial.notes);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const add = () => {
    if (text.trim() === '') return;
    const note: Note = {
      id: crypto.randomUUID().slice(0, 12),
      kind,
      text: text.trim(),
      date: null,
      source: 'user',
      lastReferenced: localToday(),
      archived: false,
    };
    setNotes([...notes, note]);
    setText('');
  };

  const save = async () => {
    setSaving(true);
    setFailure(null);
    setExpired(false);
    try {
      const blob = await sealNotebook(vaultKey, userId, { notes });
      const out = await companionApi.putNotebook(
        blob,
        base.current === null ? 'create' : { revision: base.current },
      );
      base.current = out.revision;
      onSaved({ notes }, out.revision);
    } catch (cause) {
      if (status(cause) === 401) setExpired(true);
      else if (status(cause) === 412 || status(cause) === 404) setChanged(true);
      else setFailure(problem(cause));
    }
    setSaving(false);
  };

  const visible = notes.filter((n) => !n.archived);

  return (
    <div className="grid gap-6">
      {visible.length === 0 && <EmptyNote>{t('empty')}</EmptyNote>}
      {KINDS.map((k) => {
        const group = visible.filter((n) => n.kind === k);
        return (
          group.length > 0 && (
            <section key={k} className="grid gap-2">
              <h2 className="section-title">{t(`kinds.${k}`)}</h2>
              <ul className="grid gap-2">
                {group.map((n) => (
                  <li
                    key={n.id}
                    className="flex items-start gap-3 rounded-lg border-2 border-foreground bg-card p-3"
                  >
                    <p className="min-w-0 flex-1 break-words">
                      {n.text}
                      {n.date && (
                        <span className="block text-sm text-muted-foreground">{n.date}</span>
                      )}
                    </p>
                    <Button
                      variant="outline"
                      onClick={() => setNotes(notes.filter((x) => x.id !== n.id))}
                    >
                      {t('remove')}
                      <span className="sr-only"> {n.text}</span>
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          )
        );
      })}
      <form
        className="grid gap-3 rounded-lg border-2 border-foreground bg-card p-4 shadow-[6px_6px_0_var(--color-sun)] sm:p-5"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <div className="grid gap-2">
          <Label htmlFor="note-kind">{t('addKind')}</Label>
          <NativeSelect
            id="note-kind"
            value={kind}
            onChange={(e) => setKind(e.target.value as NoteKind)}
          >
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {t(`kinds.${k}`)}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="note-text">{t('addText')}</Label>
          <Input
            id="note-text"
            value={text}
            maxLength={200}
            onChange={(e) => setText(e.target.value)}
          />
        </div>
        <Button
          type="submit"
          variant="outline"
          size="lg"
          className="justify-self-start"
          disabled={text.trim() === ''}
        >
          {t('add')}
        </Button>
      </form>
      {expired && <ExpiredNotice message={t('expired')} action={t('signIn')} />}
      {failure && (
        <p role="alert" className="error-text">
          {failure}
        </p>
      )}
      {changed && (
        <Alert role="alert">
          <AlertDescription className="grid gap-3">
            <p>{t('changed')}</p>
            <Button size="lg" className="justify-self-start" onClick={onReload}>
              {t('reload')}
            </Button>
          </AlertDescription>
        </Alert>
      )}
      <Button
        size="lg"
        className="justify-self-start"
        disabled={saving || !dirty || changed}
        onClick={() => void save()}
      >
        {saving ? t('saving') : t('save')}
      </Button>
    </div>
  );
}

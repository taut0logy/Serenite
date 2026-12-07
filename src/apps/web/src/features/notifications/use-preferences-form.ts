'use client';

import { useCallback, useEffect, useState } from 'react';
import { useLocale } from 'next-intl';
import { ApiProblem } from '@/features/vault/api-problem';
import { getPreferences, savePreferences, type Preferences } from './notifications-api';
import { clearDraft, readDraft, writeDraft } from './preferences-draft';
import { fromServer, toBody, type FormState } from './preferences-form-state';
import { preferencesSchema } from './preferences-schema';

export type Outcome = 'idle' | 'saved' | 'conflict' | 'invalid' | 'failed';

export function usePreferencesForm() {
  const locale = useLocale();
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [server, setServer] = useState<Preferences | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [outcome, setOutcome] = useState<Outcome>('idle');
  const [busy, setBusy] = useState(false);
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  const load = useCallback(async () => {
    setStatus('loading');
    try {
      const prefs = await getPreferences();
      setServer(prefs);
      setForm(fromServer(prefs, readDraft()));
      setStatus('ready');
    } catch {
      setStatus('failed');
    }
  }, []);
  useEffect(() => void load(), [load]);

  const change = (next: FormState) => {
    setForm(next);
    writeDraft(next);
    setOutcome('idle');
  };

  const save = async () => {
    if (!server || !form) return;
    const parsed = preferencesSchema.safeParse(
      toBody(form, { staff: server.staff, version: server.version, locale, timeZone }),
    );
    if (!parsed.success) return setOutcome('invalid');
    setBusy(true);
    try {
      const saved = await savePreferences(parsed.data);
      setServer({ ...saved, staff: server.staff });
      setForm(fromServer({ ...saved, staff: server.staff }));
      clearDraft();
      setOutcome('saved');
    } catch (error) {
      if (!(error instanceof ApiProblem && error.code === 'notify.version_conflict'))
        return setOutcome('failed');
      await getPreferences().then(
        (latest) => {
          setServer(latest);
          setOutcome('conflict');
        },
        () => setOutcome('failed'),
      );
    } finally {
      setBusy(false);
    }
  };

  return {
    status,
    form,
    staff: server?.staff ?? false,
    outcome,
    busy,
    timeZone,
    load,
    change,
    save,
  };
}

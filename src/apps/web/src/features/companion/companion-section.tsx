'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { Button } from '@/components/ui/button';
import { AccountSection } from '@/features/account/account-section';
import { redirectIfUnauthorized } from '@/features/auth/unauthorized';
import { ExpiredNotice } from '../diary/expired-notice';
import { companionApi, type Persona } from './companion-api';
import { CompanionChoice } from './companion-choice';
import { DEFAULT_NAME, nameProblem, withName, type NameProblem } from './default-name';
import { NameFields } from './name-fields';
import { isExpired } from './use-assistant-problem';

export function CompanionSection() {
  const t = useTranslations('companionSettings.companion');
  const p = useTranslations('assistantProblems');
  const [persona, setPersona] = useState<Persona | null | undefined>(undefined);
  const [draft, setDraft] = useState({ name: '', nameAlt: '' });
  const [failed, setFailed] = useState(false);
  const [expired, setExpired] = useState(false);
  const [nameError, setNameError] = useState<NameProblem | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const loaded = await companionApi.persona();
      setPersona(loaded);
      if (loaded) setDraft({ name: loaded.name, nameAlt: loaded.nameAlt });
    } catch (cause) {
      redirectIfUnauthorized(cause);
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async (next: Persona) => {
    setSaving(true);
    setExpired(false);
    setNameError(null);
    try {
      const saved = await companionApi.putPersona(next);
      setPersona(saved);
      setDraft({ name: saved.name, nameAlt: saved.nameAlt });
      toast.success(t('saved'));
    } catch (cause) {
      if (isExpired(cause)) setExpired(true);
      else if (nameProblem(cause)) setNameError(nameProblem(cause));
      else toast.error(t('failed'));
    }
    setSaving(false);
  };

  return (
    <AccountSection title={t('title')} description={t('body')}>
      {failed ? (
        <LoadFailed message={t('failed')} onRetry={() => void load()} />
      ) : persona === undefined ? (
        <LoadingStatus />
      ) : persona === null ? (
        <p className="text-muted-foreground">{t('none')}</p>
      ) : (
        <div className="grid gap-6">
          <CompanionChoice
            value={persona.voice}
            disabled={saving}
            onChange={(voice) => void save({ ...persona, voice })}
          />
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void save({
                ...persona,
                name: draft.name.trim() || DEFAULT_NAME,
                nameAlt: draft.nameAlt.trim(),
              });
            }}
          >
            <NameFields
              name={draft.name}
              nameAlt={draft.nameAlt}
              problem={nameError}
              onName={(name) => {
                setNameError(null);
                setDraft(withName(draft, name));
              }}
              onNameAlt={(nameAlt) => {
                setNameError(null);
                setDraft({ ...draft, nameAlt });
              }}
            />
            <Button type="submit" className="justify-self-start" disabled={saving}>
              {t('saveName')}
            </Button>
          </form>
        </div>
      )}
      {expired && <ExpiredNotice message={p('expired')} action={p('signIn')} />}
    </AccountSection>
  );
}

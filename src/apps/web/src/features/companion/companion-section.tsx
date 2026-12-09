'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { AccountSection } from '@/features/account/account-section';
import { redirectIfUnauthorized } from '@/features/auth/unauthorized';
import { ExpiredNotice } from '../diary/expired-notice';
import { companionApi, type Persona } from './companion-api';
import type { Voice } from './voices';
import { CompanionChoice } from './companion-choice';
import { isExpired } from './use-assistant-problem';

export function CompanionSection() {
  const t = useTranslations('companionSettings.companion');
  const p = useTranslations('assistantProblems');
  const names = useTranslations('companion.names');
  const [persona, setPersona] = useState<Persona | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [expired, setExpired] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setPersona(await companionApi.persona());
    } catch (cause) {
      redirectIfUnauthorized(cause);
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const change = async (voice: Voice) => {
    if (!persona) return;
    setSaving(true);
    setExpired(false);
    const swap = persona.name === names(persona.voice) ? names(voice) : persona.name;
    try {
      await companionApi.putPersona({ ...persona, voice, name: swap });
      setPersona({ ...persona, voice, name: swap });
      toast.success(t('saved'));
    } catch (cause) {
      if (isExpired(cause)) setExpired(true);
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
        <CompanionChoice value={persona.voice} disabled={saving} onChange={(c) => void change(c)} />
      )}
      {expired && <ExpiredNotice message={p('expired')} action={p('signIn')} />}
    </AccountSection>
  );
}

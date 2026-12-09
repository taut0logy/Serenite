'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { AccountSection } from '@/features/account/account-section';
import { redirectIfUnauthorized } from '@/features/auth/unauthorized';
import { ExpiredNotice } from '../diary/expired-notice';
import { companionApi, type Persona } from './companion-api';
import { isExpired } from './use-assistant-problem';

export function DiaryLinkSection() {
  const t = useTranslations('companionSettings.diary');
  const p = useTranslations('assistantProblems');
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

  const change = async (diaryLink: boolean) => {
    if (!persona) return;
    setSaving(true);
    setExpired(false);
    try {
      await companionApi.putPersona({ ...persona, diaryLink });
      setPersona({ ...persona, diaryLink });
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
        <div className="flex items-start gap-3">
          <Checkbox
            id="diary-link"
            className="mt-1"
            checked={persona.diaryLink}
            disabled={saving}
            onCheckedChange={(on) => void change(on === true)}
          />
          <Label htmlFor="diary-link" className="font-normal leading-snug">
            {t('switch')}
          </Label>
        </div>
      )}
      {expired && <ExpiredNotice message={p('expired')} action={p('signIn')} />}
    </AccountSection>
  );
}

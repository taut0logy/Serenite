'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { useProblemMessage } from '@/features/auth/use-problem-message';
import { ApiProblem } from '@/features/vault/api-problem';
import { ExpiredNotice } from '../diary/expired-notice';
import type { Persona } from './companion-api';
import { CompanionChoice } from './companion-choice';
import { DEFAULT_NAME, nameProblem, withName, type NameProblem } from './default-name';
import { NameFields } from './name-fields';

export function PersonaSetup({
  initial,
  onSave,
}: {
  initial: Persona;
  onSave: (persona: Persona) => Promise<void>;
}) {
  const t = useTranslations('companion.persona');
  const problem = useProblemMessage();
  const [persona, setPersona] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);
  const [nameError, setNameError] = useState<NameProblem | null>(null);
  const set = <K extends keyof Persona>(k: K, v: Persona[K]) => setPersona({ ...persona, [k]: v });

  const submit = async () => {
    setSaving(true);
    setFailure(null);
    setExpired(false);
    setNameError(null);
    try {
      await onSave({
        ...persona,
        name: persona.name.trim() || DEFAULT_NAME,
        nameAlt: persona.nameAlt.trim(),
      });
    } catch (cause) {
      if (cause instanceof ApiProblem && cause.status === 401) setExpired(true);
      else if (nameProblem(cause)) setNameError(nameProblem(cause));
      else setFailure(problem(cause));
    }
    setSaving(false);
  };

  return (
    <form
      className="grid gap-4 rounded-lg border-2 border-foreground bg-card p-4 shadow-[6px_6px_0_var(--color-teal)] sm:p-6"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <h2 className="section-title">{t('title')}</h2>
      <p className="text-muted-foreground">{t('intro')}</p>
      <CompanionChoice value={persona.voice} onChange={(v) => set('voice', v)} />
      <NameFields
        name={persona.name}
        nameAlt={persona.nameAlt}
        problem={nameError}
        onName={(name) => {
          setNameError(null);
          setPersona(withName(persona, name));
        }}
        onNameAlt={(nameAlt) => {
          setNameError(null);
          set('nameAlt', nameAlt);
        }}
      />
      <div className="grid gap-2">
        <Label htmlFor="persona-language">{t('language')}</Label>
        <NativeSelect
          id="persona-language"
          value={persona.language}
          onChange={(e) => set('language', e.target.value as Persona['language'])}
        >
          {(['en', 'bn', 'mixed'] as const).map((v) => (
            <option key={v} value={v}>
              {t(`languages.${v}`)}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="persona-tone">{t('tone')}</Label>
        <NativeSelect
          id="persona-tone"
          value={persona.tone}
          onChange={(e) => set('tone', e.target.value as Persona['tone'])}
        >
          {(['gentle', 'direct'] as const).map((v) => (
            <option key={v} value={v}>
              {t(`tones.${v}`)}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="flex items-start gap-3">
        <Checkbox
          id="persona-diary"
          className="mt-1"
          checked={persona.diaryLink}
          onCheckedChange={(on) => set('diaryLink', on === true)}
        />
        <div className="grid gap-1">
          <Label htmlFor="persona-diary">{t('diary')}</Label>
          <p className="text-sm text-muted-foreground">{t('diaryHint')}</p>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">{t('privacy')}</p>
      {expired && <ExpiredNotice message={t('expired')} action={t('signIn')} />}
      {failure && (
        <p role="alert" className="error-text">
          {failure}
        </p>
      )}
      <Button type="submit" size="lg" className="justify-self-start" disabled={saving}>
        {saving ? t('saving') : t('save')}
      </Button>
    </form>
  );
}

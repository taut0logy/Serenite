'use client';

import type {} from 'altcha/types/react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

export type AltchaHandle = { reset(): void; focus(): void };

type StateChange = { state: string; payload: string | null };

export function AltchaField({
  onChange,
  ref,
}: {
  onChange: (payload: string) => void;
  ref?: Ref<AltchaHandle>;
}) {
  const t = useTranslations('auth.altcha');
  const locale = useLocale();
  const widget = useRef<HTMLElement & { reset(): void }>(null);
  const box = useRef<HTMLDivElement>(null);
  const latest = useRef(onChange);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  useImperativeHandle(ref, () => ({
    reset: () => widget.current?.reset(),
    focus: () => box.current?.focus(),
  }));
  useEffect(() => {
    latest.current = onChange;
  }, [onChange]);
  useEffect(() => {
    const el = widget.current;
    if (!el) return;
    const listen = (e: Event) => {
      const { state, payload } = (e as CustomEvent<StateChange>).detail;
      latest.current(state === 'verified' && payload ? payload : '');
    };
    el.addEventListener('statechange', listen);
    return () => el.removeEventListener('statechange', listen);
  }, []);
  useEffect(() => {
    let live = true;
    import('altcha')
      .then(() => locale === 'bn' && import('altcha/i18n/bn'))
      .then(() => live && setFailed(false))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [locale, attempt]);
  return (
    <div
      ref={box}
      role="group"
      aria-label={t('label')}
      tabIndex={-1}
      className="grid gap-2 outline-none"
    >
      <altcha-widget
        ref={widget}
        challenge="/v1/auth/altcha"
        auto="onfocus"
        language={locale}
        suppressHydrationWarning
      />
      {failed && (
        <Alert variant="destructive">
          <AlertDescription>
            <p>{t('loadFailed')}</p>
            <Button type="button" variant="outline" onClick={() => setAttempt((n) => n + 1)}>
              {t('retry')}
            </Button>
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
}

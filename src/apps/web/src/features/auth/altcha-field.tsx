'use client';

import type {} from 'altcha/types/react';
import { useLocale } from 'next-intl';
import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';

export type AltchaHandle = { reset(): void; focus(): void };

type StateChange = { state: string; payload: string | null };

export function AltchaField({
  onChange,
  ref,
}: {
  onChange: (payload: string) => void;
  ref?: Ref<AltchaHandle>;
}) {
  const locale = useLocale();
  const widget = useRef<HTMLElement & { reset(): void }>(null);
  const box = useRef<HTMLDivElement>(null);
  useImperativeHandle(ref, () => ({
    reset: () => widget.current?.reset(),
    focus: () => box.current?.focus(),
  }));
  useEffect(() => {
    const el = widget.current;
    if (!el) return;
    const listen = (e: Event) => {
      const { state, payload } = (e as CustomEvent<StateChange>).detail;
      onChange(state === 'verified' && payload ? payload : '');
    };
    el.addEventListener('statechange', listen);
    void import('altcha').then(() => locale === 'bn' && import('altcha/i18n/bn'));
    return () => el.removeEventListener('statechange', listen);
  }, [locale, onChange]);
  return (
    <div ref={box} tabIndex={-1} className="outline-none">
      <altcha-widget
        ref={widget}
        challenge="/v1/auth/altcha"
        auto="onfocus"
        language={locale}
        suppressHydrationWarning
      />
    </div>
  );
}

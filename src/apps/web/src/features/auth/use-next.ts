'use client';

import { useSearchParams } from 'next/navigation';
import { stripLocale } from '@/lib/strip-locale';
import { safeRedirect } from '@/lib/safe-redirect';

export function useNext() {
  const requested = useSearchParams().get('next');
  const target = stripLocale(safeRedirect(requested, '/account'));
  const carry = (path: string) =>
    requested === null ? path : `${path}?${new URLSearchParams({ next: target })}`;
  return { target, carry };
}

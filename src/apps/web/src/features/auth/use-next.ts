'use client';

import { useSearchParams } from 'next/navigation';
import { safeNext } from '@/lib/safe-next';

export function useNext() {
  const requested = useSearchParams().get('next');
  const target = safeNext(requested);
  const carry = (path: string) =>
    requested === null ? path : `${path}?${new URLSearchParams({ next: target })}`;
  return { target, carry };
}

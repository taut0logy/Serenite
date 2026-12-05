'use client';

import { useSearchParams } from 'next/navigation';
import { safeNext } from '@/lib/safe-next';
import { withNext } from './next-link';

export function useNext() {
  const requested = useSearchParams().get('next');
  return { target: safeNext(requested), carry: (path: string) => withNext(path, requested) };
}

'use client';

import { useLocale } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { getPathname } from '@/i18n/navigation';
import { safeNext } from '@/lib/safe-next';
import { withNext } from './next-link';

export function useNext() {
  const requested = useSearchParams().get('next');
  const locale = useLocale();
  const target = safeNext(requested);
  return {
    target,
    carry: (path: string) => withNext(path, requested),
    // a full load: guests prefetch protected links and the router caches their sign-in redirect
    enter: () => window.location.replace(getPathname({ href: target, locale })),
  };
}

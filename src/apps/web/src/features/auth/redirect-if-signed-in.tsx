'use client';

import { useEffect } from 'react';
import { useRouter } from '@/i18n/navigation';
import { authClient } from './auth-client';
import { useNext } from './use-next';

export function RedirectIfSignedIn() {
  const { data } = authClient.useSession();
  const { target } = useNext();
  const router = useRouter();
  useEffect(() => {
    if (data) router.replace(target);
  }, [data, router, target]);
  return null;
}

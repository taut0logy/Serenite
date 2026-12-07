'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { LoadingStatus } from '@/components/loading-status';
import { useRouter } from '@/i18n/navigation';
import { authClient } from './auth-client';
import { settle } from './problem';
import { clearAllPasses } from '@/features/meeting/session-pass-store';
import { markSigningOut } from './unauthorized';
import { useNext } from './use-next';

export function GuestOnly({ children }: { children: ReactNode }) {
  const { data, isPending } = authClient.useSession();
  const { target } = useNext();
  const router = useRouter();
  const expired = useSearchParams().get('expired') === '1';
  const [clearing, setClearing] = useState(expired);
  useEffect(() => {
    if (!expired) return;
    // A service rejected the token while the cookie still looks valid: drop it, never bounce back.
    markSigningOut(true);
    clearAllPasses();
    void settle(() => authClient.signOut()).then(() => setClearing(false));
  }, [expired]);
  useEffect(() => {
    if (data && !expired) router.replace(target);
  }, [data, expired, router, target]);
  if (expired ? !clearing : !isPending && !data) return children;
  return <LoadingStatus className="flex-1 items-center" />;
}

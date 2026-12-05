'use client';

import { useEffect, type ReactNode } from 'react';
import { LoadingStatus } from '@/components/loading-status';
import { useRouter } from '@/i18n/navigation';
import { authClient } from './auth-client';
import { useNext } from './use-next';

export function GuestOnly({ children }: { children: ReactNode }) {
  const { data, isPending } = authClient.useSession();
  const { target } = useNext();
  const router = useRouter();
  useEffect(() => {
    if (data) router.replace(target);
  }, [data, router, target]);
  if (!isPending && !data) return children;
  return <LoadingStatus className="flex-1 items-center" />;
}

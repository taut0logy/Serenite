'use client';

import { Loader2Icon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, type ReactNode } from 'react';
import { useRouter } from '@/i18n/navigation';
import { authClient } from './auth-client';
import { useNext } from './use-next';

export function GuestOnly({ children }: { children: ReactNode }) {
  const t = useTranslations('status');
  const { data, isPending } = authClient.useSession();
  const { target } = useNext();
  const router = useRouter();
  useEffect(() => {
    if (data) router.replace(target);
  }, [data, router, target]);
  if (!isPending && !data) return children;
  return (
    <div role="status" className="flex flex-1 items-center justify-center p-8">
      <Loader2Icon className="size-6 animate-spin text-muted-foreground" aria-hidden />
      <span className="sr-only">{t('loading')}</span>
    </div>
  );
}

'use client';

import { toast } from 'sonner';
import { useTranslations } from 'next-intl';
import { authClient } from '@/features/auth/auth-client';
import { useRouter } from '@/i18n/navigation';

export function useSignOut() {
  const t = useTranslations('account');
  const router = useRouter();
  return async () => {
    const ok = await authClient.signOut().then(
      ({ error }) => !error,
      () => false,
    );
    if (ok) router.replace('/');
    else toast.error(t('signOutFailed'));
  };
}

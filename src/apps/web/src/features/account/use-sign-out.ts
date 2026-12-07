'use client';

import { toast } from 'sonner';
import { useTranslations } from 'next-intl';
import { authClient } from '@/features/auth/auth-client';
import { markSigningOut } from '@/features/auth/unauthorized';
import { clearAllPasses } from '@/features/meeting/session-pass-store';
import { useRouter } from '@/i18n/navigation';

export function useSignOut() {
  const t = useTranslations('account');
  const router = useRouter();
  return async () => {
    markSigningOut(true);
    const ok = await authClient.signOut().then(
      ({ error }) => !error,
      () => false,
    );
    if (ok) {
      clearAllPasses();
      router.replace('/');
    } else {
      markSigningOut(false);
      toast.error(t('signOutFailed'));
    }
  };
}

'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { authClient } from '@/features/auth/auth-client';
import { nextOf } from '@/features/auth/sign-in-redirect';
import { useRouter } from '@/i18n/navigation';

export function ReauthNotice() {
  const t = useTranslations('account.reauth');
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const signInAgain = async () => {
    setPending(true);
    await authClient.signOut().catch(() => undefined);
    const next = nextOf(window.location.pathname, window.location.search);
    router.push({ pathname: '/sign-in', query: { next } });
  };
  return (
    <Alert role="status" className="gap-3">
      <AlertDescription className="grid gap-3">
        <p>{t('message')}</p>
        <Button
          className="justify-self-start"
          disabled={pending}
          onClick={() => void signInAgain()}
        >
          {t('action')}
        </Button>
      </AlertDescription>
    </Alert>
  );
}

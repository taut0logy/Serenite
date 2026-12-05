'use client';

import { LogOutIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useSignOut } from './use-sign-out';

export function SignOutButton() {
  const t = useTranslations('account');
  const signOut = useSignOut();
  const [pending, setPending] = useState(false);
  return (
    <Button
      variant="outline"
      disabled={pending}
      onClick={() => {
        setPending(true);
        void signOut().finally(() => setPending(false));
      }}
    >
      <LogOutIcon aria-hidden />
      {t('signOut')}
    </Button>
  );
}

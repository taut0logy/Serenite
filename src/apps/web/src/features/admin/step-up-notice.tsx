'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ReauthNotice } from '@/features/account/reauth-notice';
import { Link } from '@/i18n/navigation';
import { usePathname } from '@/i18n/navigation';
import { STEP_UP_CLEAR_EVENT, STEP_UP_EVENT, type StepUpKind } from './step-up';

export function StepUpNotice() {
  const t = useTranslations('admin.stepUp');
  const [kind, setKind] = useState<StepUpKind | null>(null);
  const pathname = usePathname();
  useEffect(() => setKind(null), [pathname]);
  useEffect(() => {
    const on = (event: Event) => setKind((event as CustomEvent<StepUpKind>).detail);
    const clear = () => setKind(null);
    window.addEventListener(STEP_UP_EVENT, on);
    window.addEventListener(STEP_UP_CLEAR_EVENT, clear);
    return () => {
      window.removeEventListener(STEP_UP_EVENT, on);
      window.removeEventListener(STEP_UP_CLEAR_EVENT, clear);
    };
  }, []);
  if (kind === 'reauth') return <ReauthNotice />;
  if (kind !== 'two_factor') return null;
  return (
    <Alert role="status">
      <AlertDescription className="grid gap-3">
        <p className="font-medium">{t('twoFactor.title')}</p>
        <p>{t('twoFactor.body')}</p>
        <Button asChild className="justify-self-start">
          <Link href="/account/security">{t('twoFactor.action')}</Link>
        </Button>
      </AlertDescription>
    </Alert>
  );
}

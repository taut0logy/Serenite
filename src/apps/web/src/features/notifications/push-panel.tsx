'use client';

import { useTranslations } from 'next-intl';
import { LoadingStatus } from '@/components/loading-status';
import { AccountSection } from '@/features/account/account-section';
import { Button } from '@/components/ui/button';
import { usePushPanel } from './use-push-panel';

export function PushPanel() {
  const t = useTranslations('notifications.settings.push');
  const p = usePushPanel();

  if (p.state === 'checking') return <LoadingStatus />;
  if (p.state === 'unavailable')
    return <p className="text-sm text-muted-foreground">{t('unavailable')}</p>;
  const note: Partial<Record<typeof p.state, string>> = {
    unsupported: t('unsupported'),
    'needs-install': t('needsInstall'),
    denied: t('denied'),
    error: t('failed'),
    on: t('enabled'),
  };
  const message = note[p.state];
  return (
    <AccountSection title={t('title')} description={t('description')}>
      {message && <p role={p.state === 'error' ? 'alert' : 'status'}>{message}</p>}
      {p.state === 'on' && (
        <Button
          variant="outline"
          className="justify-self-start"
          disabled={p.busy}
          onClick={() => void p.disable()}
        >
          {t('disable')}
        </Button>
      )}
      {(p.state === 'off' || p.state === 'denied' || p.state === 'error') && (
        <Button
          className="justify-self-start"
          disabled={p.busy}
          onClick={() => void (p.ready ? p.enable() : p.detect())}
        >
          {p.ready ? t('enable') : t('retry')}
        </Button>
      )}
    </AccountSection>
  );
}

'use client';

import { useTranslations } from 'next-intl';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

export function VaultLoadError({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations('vault.settings');
  return (
    <Alert variant="destructive">
      <AlertDescription className="grid gap-3">
        <p>{t('loadFailed')}</p>
        <Button variant="outline" className="justify-self-start" onClick={onRetry}>
          {t('retry')}
        </Button>
      </AlertDescription>
    </Alert>
  );
}

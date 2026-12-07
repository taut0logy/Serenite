'use client';

import { useTranslations } from 'next-intl';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

export function PermissionHelp({ absent, onRetry }: { absent: boolean; onRetry: () => void }) {
  const t = useTranslations('meeting.permission');
  return (
    <Alert className="min-w-0">
      <AlertDescription className="grid gap-3">
        <p className="font-medium text-foreground">{absent ? t('absentTitle') : t('title')}</p>
        {!absent && (
          <ol className="grid list-decimal gap-1 ps-5">
            <li>{t('step1')}</li>
            <li>{t('step2')}</li>
            <li>{t('step3')}</li>
          </ol>
        )}
        <p>{t('listenOnly')}</p>
        <Button variant="outline" onClick={onRetry}>
          {t('retry')}
        </Button>
      </AlertDescription>
    </Alert>
  );
}

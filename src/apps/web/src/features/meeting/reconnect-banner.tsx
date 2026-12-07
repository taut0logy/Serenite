'use client';

import { useTranslations } from 'next-intl';
import { Alert, AlertDescription } from '@/components/ui/alert';

export function ReconnectBanner({ show }: { show: boolean }) {
  const t = useTranslations('meeting.room');
  if (!show) return null;
  return (
    <Alert role="status">
      <AlertDescription className="text-foreground">{t('reconnectingBanner')}</AlertDescription>
    </Alert>
  );
}

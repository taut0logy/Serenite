'use client';

import { useTranslations } from 'next-intl';
import { StatusMessage } from '@/components/shell/status-message';
import { Button } from '@/components/ui/button';

export default function ErrorPage({ retry }: { retry: () => void }) {
  const t = useTranslations('errors.error');
  return (
    <StatusMessage
      title={t('title')}
      description={t('description')}
      action={<Button onClick={retry}>{t('retry')}</Button>}
    />
  );
}

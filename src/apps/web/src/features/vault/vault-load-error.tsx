'use client';

import { useTranslations } from 'next-intl';
import { LoadFailed } from '@/components/load-failed';

export function VaultLoadError({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations('vault.settings');
  return <LoadFailed message={t('loadFailed')} onRetry={onRetry} />;
}

'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';

export function PagedFooter({
  hasMore,
  more,
  onMore,
}: {
  hasMore: boolean;
  more: 'idle' | 'loading' | 'failed';
  onMore: () => void;
}) {
  const t = useTranslations('admin.list');
  if (!hasMore) return null;
  return (
    <div className="grid justify-items-start gap-2">
      {more === 'failed' && (
        <p role="alert" className="error-text">
          {t('moreFailed')}
        </p>
      )}
      <Button variant="outline" disabled={more === 'loading'} onClick={onMore}>
        {t('more')}
      </Button>
    </div>
  );
}

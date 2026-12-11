'use client';

import { useTranslations } from 'next-intl';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { PagedFooter } from '../paged-footer';
import { usePagedList } from '../use-paged-list';
import { failedApi } from './failed-api';
import { FailedRow } from './failed-row';
import { EmptyNote } from '@/components/empty-note';

export function FailedBoard() {
  const t = useTranslations('admin.failed');
  const { items, hasMore, failed, more, load, loadMore } = usePagedList(failedApi.list, null);
  return (
    <div className="grid gap-4">
      {failed && <LoadFailed message={t('loadFailed')} onRetry={() => void load()} />}
      {!failed && !items && <LoadingStatus />}
      {items && items.length === 0 && <EmptyNote>{t('empty')}</EmptyNote>}
      {items && items.length > 0 && (
        <ul className="grid gap-3">
          {items.map((event) => (
            <FailedRow key={event.seq} event={event} onChanged={() => void load()} />
          ))}
        </ul>
      )}
      <PagedFooter hasMore={hasMore} more={more} onMore={() => void loadMore()} />
    </div>
  );
}

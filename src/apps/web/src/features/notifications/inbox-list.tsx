'use client';

import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { Button } from '@/components/ui/button';
import { InboxItem } from './inbox-item';
import { useInbox } from './use-inbox';
import { EmptyNote } from '@/components/empty-note';

export function InboxList() {
  const t = useTranslations('notifications');
  const inbox = useInbox();

  if (inbox.status === 'loading') return <LoadingStatus />;
  if (inbox.status === 'failed')
    return <LoadFailed message={t('loadFailed')} onRetry={() => void inbox.load()} />;
  if (inbox.items.length === 0) return <EmptyNote>{t('empty')}</EmptyNote>;

  const failed = () => toast.error(t('actionFailed'));
  return (
    <div className="grid gap-4">
      {inbox.items.some((i) => i.readAt === null) && (
        <Button
          variant="outline"
          className="justify-self-start"
          onClick={() => void inbox.read('all').catch(failed)}
        >
          {t('markAll')}
        </Button>
      )}
      <ul className="grid gap-3">
        {inbox.items.map((item) => (
          <InboxItem
            key={item.id}
            item={item}
            onOpen={(i) => i.readAt === null && void inbox.read([i.id]).catch(() => undefined)}
          />
        ))}
      </ul>
      {inbox.moreFailed && (
        <p role="alert" className="error-text">
          {t('moreFailed')}
        </p>
      )}
      {inbox.hasMore && (
        <Button
          variant="outline"
          className="justify-self-start"
          disabled={inbox.busy}
          onClick={() => void inbox.more()}
        >
          {t('more')}
        </Button>
      )}
    </div>
  );
}

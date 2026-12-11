'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { useProblemMessage } from '@/features/auth/use-problem-message';
import { Link } from '@/i18n/navigation';
import { NotAvailable } from './not-available';
import { QUEUE_LIMIT, loadQueue } from './support-api';
import { StaleNote } from './stale-note';
import { useLive } from './use-live';
import { EmptyNote } from '@/components/empty-note';

const POLL_MS = 30_000;
const KINDS = ['support_request', 'support_message'] as const;

export function QueueList() {
  const t = useTranslations('support.queue');
  const problem = useProblemMessage();
  const format = useFormatter();
  const { state, retry, stale } = useLive(loadQueue, POLL_MS, KINDS);

  if (state.status === 'loading') return <LoadingStatus />;
  if (state.status === 'failed') {
    const status = (state.failure as { status?: unknown }).status;
    if (status === 403) return <NotAvailable />;
    return (
      <LoadFailed
        message={`${t('loadFailed')} ${problem(state.failure)}`}
        onRetry={() => void retry()}
      />
    );
  }
  const { items } = state.data;
  if (items.length === 0) return <EmptyNote>{t('empty')}</EmptyNote>;
  return (
    <>
      <StaleNote stale={stale} />
      {items.length >= QUEUE_LIMIT && (
        <p className="text-sm text-muted-foreground">{t('full', { count: QUEUE_LIMIT })}</p>
      )}
      <ul className="grid gap-3">
        {items.map((i) => (
          <li key={i.id}>
            <Link
              href={`/support/queue/${i.id}`}
              className="grid gap-1 rounded-lg border-2 border-border p-4 hover:bg-muted focus-visible:focus-ring"
            >
              <span className="font-medium break-words">{i.memberName}</span>
              {i.reason === 'companion' && (
                <span className="text-sm font-medium">
                  {i.level === 3 ? t('companionUrgent') : t('companionNeeds')}
                </span>
              )}
              <span className="text-sm">
                {i.status === 'open' ? t('open') : t('claimed', { name: i.responderName ?? '' })}
              </span>
              <span className="text-sm text-muted-foreground">
                {t('opened', {
                  date: format.dateTime(new Date(i.openedAt), {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  }),
                })}
                {' · '}
                {t('messages', { count: i.messageCount })}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

import { useFormatter, useTranslations } from 'next-intl';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useProblemMessage } from '@/features/auth/use-problem-message';
import { BandBadge } from './band-badge';
import type { HistoryItem } from './use-results';

export function HistoryList({
  items,
  hasMore,
  loadingMore,
  moreError,
  onMore,
}: {
  items: HistoryItem[];
  hasMore: boolean;
  loadingMore: boolean;
  moreError: unknown;
  onMore: () => void;
}) {
  const t = useTranslations('results.history');
  const problem = useProblemMessage();
  const format = useFormatter();
  return (
    <section className="grid gap-3" aria-labelledby="history-title">
      <h2 id="history-title" className="text-lg font-semibold">
        {t('title')}
      </h2>
      <ul className="grid gap-2">
        {items.map((item) => (
          <li
            key={item.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3"
          >
            <time dateTime={item.completedAt}>
              {format.dateTime(new Date(item.completedAt), { dateStyle: 'long' })}
            </time>
            {!item.riskEscalated && <BandBadge band={item.overallSeverity} />}
          </li>
        ))}
      </ul>
      <div role="alert">
        {moreError != null && (
          <Alert variant="destructive">
            <AlertDescription>
              {t('moreFailed')} {problem(moreError)}
            </AlertDescription>
          </Alert>
        )}
      </div>
      {hasMore && (
        <Button
          variant="outline"
          className="justify-self-start"
          disabled={loadingMore}
          aria-busy={loadingMore}
          onClick={onMore}
        >
          {loadingMore ? t('loading') : moreError != null ? t('retry') : t('more')}
        </Button>
      )}
    </section>
  );
}

'use client';

import { useTranslations } from 'next-intl';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { GroupCard } from './group-card';
import { groupProblemKey, problemCode } from './problem-message';
import { useBrowse } from './use-browse';
import { EmptyNote } from '@/components/empty-note';

export function GroupList() {
  const t = useTranslations('groups');
  const browse = useBrowse();
  const failure = browse.error != null ? t(groupProblemKey(problemCode(browse.error))) : '';
  return (
    <section
      className="grid gap-5 border-t-2 border-foreground pt-10"
      aria-labelledby="browse-title"
    >
      <h2 id="browse-title" className="section-title">
        {t('browse.title')}
      </h2>
      {browse.status === 'loading' && <LoadingStatus />}
      {browse.status === 'failed' && (
        <LoadFailed
          message={`${t('browse.loadFailed')} ${failure}`}
          onRetry={() => void browse.first()}
        />
      )}
      {browse.status === 'ready' && browse.items.length === 0 && (
        <EmptyNote>{t('browse.empty')}</EmptyNote>
      )}
      {browse.items.length > 0 && (
        <ul className="grid gap-4 md:grid-cols-2">
          {browse.items.map((group) => (
            <li key={group.id} className="grid min-w-0">
              <GroupCard group={group} />
            </li>
          ))}
        </ul>
      )}
      {browse.status === 'ready' && browse.error != null && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>
            {t('browse.moreFailed')} {failure}
          </AlertDescription>
        </Alert>
      )}
      {browse.status === 'ready' && browse.hasMore && (
        <Button
          variant="outline"
          className="justify-self-start"
          disabled={browse.loadingMore}
          aria-busy={browse.loadingMore}
          onClick={() => void browse.more()}
        >
          {browse.loadingMore
            ? t('browse.loading')
            : browse.error != null
              ? t('actions.retry')
              : t('browse.more')}
        </Button>
      )}
    </section>
  );
}

'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { Button } from '@/components/ui/button';
import { AccountSection } from '@/features/account/account-section';
import { attempt, loadOccurrences, type Group, type Occurrence } from './admin-api';
import { OccurrenceActions } from './occurrence-actions';
import { useGroupProblem } from './use-group-problem';
import { EmptyNote } from '@/components/empty-note';

export function OccurrenceList({
  group,
  onFollow,
  onChanged,
}: {
  group: Group;
  onFollow: (occurrence: Occurrence) => void;
  onChanged: () => void;
}) {
  const t = useTranslations('groupAdmin.occurrences');
  const problem = useGroupProblem();
  const format = useFormatter();
  const timeZone = group.schedule?.timezone ?? 'Asia/Dhaka';
  const [items, setItems] = useState<Occurrence[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [more, setMore] = useState(false);
  const busy = useRef(false);

  const load = useCallback(
    async (after?: string) => {
      if (busy.current) return;
      busy.current = true;
      setError(null);
      setMore(after !== undefined);
      const result = await attempt(() => loadOccurrences(group.id, after));
      busy.current = false;
      setMore(false);
      if ('error' in result) return setError(result.error);
      setItems((rows) => (after ? [...(rows ?? []), ...result.data.items] : result.data.items));
      setCursor(result.data.nextCursor);
    },
    [group.id],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const when = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: 'full', timeStyle: 'short', timeZone });

  return (
    <AccountSection title={t('title')} description={t('description', { timezone: timeZone })}>
      {items === null && !error && <LoadingStatus />}
      {error !== null && (
        <LoadFailed message={`${t('loadFailed')} ${problem(error)}`} onRetry={() => void load()} />
      )}
      {items?.length === 0 && <EmptyNote>{t('empty')}</EmptyNote>}
      {items && items.length > 0 && (
        <ul className="grid gap-3">
          {items.map((o) => (
            <li key={o.id} className="grid gap-2 rounded-lg border-2 border-border bg-card p-3">
              <p className="font-medium break-words">{when(o.startsAt)}</p>
              {o.status === 'cancelled' && (
                <p className="text-sm text-muted-foreground">{t('cancelled')}</p>
              )}
              {o.status === 'scheduled' && new Date(o.startsAt) > new Date() && (
                <OccurrenceActions
                  occurrence={o}
                  timeZone={timeZone}
                  canFollow={group.schedule !== null}
                  onFollow={() => onFollow(o)}
                  onChanged={() => {
                    void load();
                    onChanged();
                  }}
                />
              )}
            </li>
          ))}
        </ul>
      )}
      {cursor && (
        <Button
          variant="outline"
          className="justify-self-start"
          disabled={more}
          onClick={() => void load(cursor)}
        >
          {t('more')}
        </Button>
      )}
    </AccountSection>
  );
}

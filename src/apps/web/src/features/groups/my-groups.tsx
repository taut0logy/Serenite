'use client';

import { useTranslations } from 'next-intl';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { Button } from '@/components/ui/button';
import { useNotificationEvent } from '@/features/notifications/use-notification-event';
import { Link } from '@/i18n/navigation';
import { loadMine, loadSuggestion, loadSupportThread } from './groups-api';
import { MembershipRow } from './membership-row';
import { PausedNotice } from './paused-notice';
import { groupProblemKey, problemCode } from './problem-message';
import { SuggestionCard } from './suggestion-card';
import { useLoad } from './use-load';

const LIVE = ['session_live'] as const;

export function MyGroups() {
  const t = useTranslations('groups');
  const mine = useLoad(loadMine);
  const support = useLoad(loadSupportThread);
  const suggestion = useLoad(loadSuggestion);
  const refresh = () => {
    void mine.reload(true);
    void suggestion.reload(true);
  };

  useNotificationEvent(LIVE, () => void mine.reload(true));

  if (mine.status === 'loading') return <LoadingStatus />;
  if (mine.status === 'failed' || !mine.data)
    return (
      <LoadFailed
        message={`${t('mine.loadFailed')} ${t(groupProblemKey(problemCode(mine.failure)))}`}
        onRetry={() => void mine.reload()}
      />
    );
  const { memberships, facilitating } = mine.data;
  const names = new Map(
    [...memberships.map((m) => m.group), ...facilitating].map((g) => [g.id, g.name]),
  );
  const open = support.data?.thread?.status;
  const current = suggestion.data?.suggestion;

  return (
    <div className="grid gap-6">
      {(open === 'open' || open === 'claimed') && <PausedNotice />}
      {current && <SuggestionCard suggestion={current} onChanged={refresh} />}
      {memberships.length === 0 && facilitating.length === 0 ? (
        <section className="halftone grid justify-items-start gap-3 rounded-lg border-2 border-dashed border-foreground/40 p-6 sm:p-10">
          <h2 className="section-title">{t('mine.empty.title')}</h2>
          <p className="max-w-xl text-muted-foreground">{t('mine.empty.body')}</p>
          <Button asChild size="lg">
            <Link href="/groups">{t('actions.recommendations')}</Link>
          </Button>
        </section>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {facilitating.map((group) => (
            <li key={group.id} className="grid min-w-0">
              <MembershipRow group={group} facilitating onLeft={refresh} />
            </li>
          ))}
          {memberships.map((m) => (
            <li key={m.group.id} className="grid min-w-0">
              <MembershipRow
                group={m.group}
                conflictNames={m.conflictsWith.flatMap((id) => names.get(id) ?? [])}
                onLeft={refresh}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

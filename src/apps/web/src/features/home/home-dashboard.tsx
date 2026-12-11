'use client';

import { useTranslations } from 'next-intl';
import { LoadingStatus } from '@/components/loading-status';
import { PageHeader } from '@/components/shell/page-header';
import { Button } from '@/components/ui/button';
import { loadReassessment } from '@/features/assessment/profile-api';
import { authClient } from '@/features/auth/auth-client';
import { GroupFacts } from '@/features/groups/group-facts';
import { loadMine, loadSupportThread } from '@/features/groups/groups-api';
import { PausedNotice } from '@/features/groups/paused-notice';
import { useLoad } from '@/features/groups/use-load';
import { SessionButton } from '@/features/meeting/session-button';
import { useNotificationEvent } from '@/features/notifications/use-notification-event';
import { Link } from '@/i18n/navigation';
import { CheckinCard } from './checkin-card';
import { NextStep } from './next-step';
import { QuickLinks } from './quick-links';

const LIVE = ['session_live'] as const;

export function HomeDashboard() {
  const t = useTranslations('dashboard');
  const { data: session } = authClient.useSession();
  const mine = useLoad(loadMine);
  const support = useLoad(loadSupportThread);
  const check = useLoad(loadReassessment);
  useNotificationEvent(LIVE, () => void mine.reload(true));

  const name = session?.user.name.split(' ')[0];
  const thread = support.data?.thread?.status;
  const paused = thread === 'open' || thread === 'claimed';
  const groups = mine.data
    ? [...mine.data.facilitating, ...mine.data.memberships.map((m) => m.group)]
    : [];
  const loading = mine.status === 'loading' || check.status === 'loading';

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-10 px-4 py-8 sm:px-6 sm:py-12">
      <PageHeader
        title={name ? t('greeting', { name }) : t('greetingPlain')}
        description={t('intro')}
      />
      {paused && <PausedNotice />}
      {loading ? (
        <LoadingStatus />
      ) : groups.length > 0 ? (
        <NextStep step="session">
          <ul className="grid gap-3 md:grid-cols-2">
            {groups.slice(0, 2).map((group) => (
              <li
                key={group.id}
                className="grid min-w-0 content-start gap-4 rounded-lg border-2 border-ink bg-card p-5 text-card-foreground"
              >
                <Link
                  href={`/groups/${group.id}`}
                  className="font-display text-2xl font-black [overflow-wrap:anywhere] underline-offset-4 [font-stretch:112%] hover:underline"
                >
                  {group.name}
                </Link>
                <GroupFacts group={group} />
                <SessionButton group={group} />
              </li>
            ))}
          </ul>
          <Button
            asChild
            variant="link"
            className="justify-self-start px-0 text-band-foreground decoration-band-foreground/40"
          >
            <Link href="/groups/mine">{t('next.session.all')}</Link>
          </Button>
        </NextStep>
      ) : check.data?.hasAssessment ? (
        <NextStep step="matches" href="/groups" />
      ) : (
        <NextStep step="checkIn" href="/assessment" />
      )}
      {check.data?.hasAssessment && (
        <CheckinCard lastAt={check.data.lastCompletedAt} due={check.data.due} />
      )}
      <QuickLinks />
    </div>
  );
}

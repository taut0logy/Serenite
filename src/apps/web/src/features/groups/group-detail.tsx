'use client';

import { useCallback, useState } from 'react';
import { ArrowLeftIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { Button } from '@/components/ui/button';
import { SessionButton } from '@/features/meeting/session-button';
import { useNotificationEvent } from '@/features/notifications/use-notification-event';
import { Link } from '@/i18n/navigation';
import { GroupFacts } from './group-facts';
import { loadGroup } from './groups-api';
import { JoinDialog } from './join-dialog';
import { LeaveDialog } from './leave-dialog';
import { groupProblemKey, groupProblemNext, problemCode } from './problem-message';
import { ProblemNotice } from './problem-notice';
import { useLoad } from './use-load';

const LIVE = ['session_live'] as const;

export function GroupDetail({ id }: { id: string }) {
  const t = useTranslations('groups');
  const run = useCallback(() => loadGroup(id), [id]);
  const group = useLoad(run);
  useNotificationEvent(LIVE, () => void group.reload(true));
  const [joining, setJoining] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [refusal, setRefusal] = useState<unknown>(null);

  if (group.status === 'loading') return <LoadingStatus />;
  if (group.status === 'failed' || !group.data) {
    const missing =
      problemCode(group.failure) === 'group.not_found' ||
      (group.failure as { status?: unknown }).status === 400;
    return missing ? (
      <section className="grid justify-items-start gap-3">
        <h1 className="page-title">{t('notFound.title')}</h1>
        <p>{t('notFound.body')}</p>
        <Button asChild size="lg">
          <Link href="/groups">{t('actions.browse')}</Link>
        </Button>
      </section>
    ) : (
      <LoadFailed
        message={`${t('detail.loadFailed')} ${t(groupProblemKey(problemCode(group.failure)))}`}
        onRetry={() => void group.reload()}
      />
    );
  }
  const data = group.data;
  const held = groupProblemNext(problemCode(refusal)) === 'paused';
  const refused = (error: unknown) => {
    setRefusal(error);
    setJoining(false);
    if (problemCode(error) === 'group.full') void group.reload(true);
  };

  return (
    <article className="grid gap-8">
      <Link
        href="/groups"
        className="inline-flex min-h-touch w-fit items-center gap-2 text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
      >
        <ArrowLeftIcon aria-hidden className="size-4" />
        {t('detail.back')}
      </Link>
      {refusal != null && <ProblemNotice error={refusal} onRetry={() => setJoining(true)} />}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <div className="grid gap-5">
          <h1 className="page-title">{data.name}</h1>
          <p className="text-lg text-muted-foreground [overflow-wrap:anywhere]">
            {data.description}
          </p>
          {data.isMember ? (
            <div className="grid gap-3">
              <p
                role="status"
                className="justify-self-start rounded-sm border-2 border-ink bg-teal px-3 py-1 font-bold text-ink"
              >
                {t('detail.isMember')}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button asChild size="lg">
                  <Link href="/groups/mine">{t('actions.mine')}</Link>
                </Button>
                <Button variant="outline" size="lg" onClick={() => setLeaving(true)}>
                  {t('leave.button')}
                </Button>
              </div>
            </div>
          ) : (
            !held && (
              <Button size="lg" className="justify-self-start" onClick={() => setJoining(true)}>
                {t('join.button')}
              </Button>
            )
          )}
        </div>
        <aside className="halftone grid gap-5 rounded-lg border-2 border-foreground bg-card p-6 shadow-[8px_8px_0_var(--color-sun)]">
          <GroupFacts group={data} />
          <SessionButton group={data} />
        </aside>
      </div>
      <JoinDialog
        group={data}
        open={joining}
        onOpenChange={setJoining}
        onJoined={() => {
          setRefusal(null);
          setJoining(false);
          void group.reload(true);
        }}
        onRefused={refused}
      />
      <LeaveDialog
        groupId={data.id}
        name={data.name}
        open={leaving}
        onOpenChange={setLeaving}
        onLeft={() => {
          setRefusal(null);
          void group.reload(true);
        }}
      />
    </article>
  );
}

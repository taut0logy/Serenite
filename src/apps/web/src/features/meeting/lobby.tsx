'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { AssessmentNeeded } from '@/features/groups/assessment-needed';
import { formatOccurrence } from '@/features/groups/format-occurrence';
import type { GroupView } from '@/features/groups/groups-api';
import { PausedNotice } from '@/features/groups/paused-notice';
import { Link } from '@/i18n/navigation';
import { DeviceCheck } from './device-check';
import { joinProblemKey, joinProblemNext } from './join-problem';
import type { MeetingState } from './meeting-reducer';
import { NotRecorded } from './not-recorded';
import type { LocalMedia } from './use-local-media';

export function JoinRefusal({
  code,
  groupId,
  onRetry,
}: {
  code: string;
  groupId: string;
  onRetry: () => void;
}) {
  const t = useTranslations('meeting');
  const next = joinProblemNext(code);
  if (next === 'paused') return <PausedNotice />;
  if (next === 'checkin') return <AssessmentNeeded />;
  return (
    <Alert variant="destructive" className="min-w-0">
      <AlertDescription className="grid gap-3">
        <p>{t(joinProblemKey(code))}</p>
        {next === 'group' && (
          <Button asChild variant="outline">
            <Link href={`/groups/${groupId}`}>{t('actions.group')}</Link>
          </Button>
        )}
        {next === 'mine' && (
          <Button asChild variant="outline">
            <Link href="/groups/mine">{t('actions.mine')}</Link>
          </Button>
        )}
        {next === 'retry' && (
          <Button variant="outline" onClick={onRetry}>
            {t('actions.retry')}
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}

export function Lobby({
  group,
  occurrenceId,
  local,
  state,
  name,
  onJoin,
}: {
  group: GroupView;
  occurrenceId: string;
  local: LocalMedia;
  state: MeetingState;
  name: string;
  onJoin: () => void;
}) {
  const t = useTranslations('meeting');
  const locale = useLocale();
  const slot = group.nextOccurrence?.id === occurrenceId ? group.nextOccurrence : null;
  const when =
    slot &&
    formatOccurrence(
      slot.startsAt,
      slot.endsAt,
      locale,
      Intl.DateTimeFormat().resolvedOptions().timeZone,
      group.schedule?.timezone ?? 'UTC',
    ).when;
  const joining = state.phase === 'joining';
  return (
    <section className="grid min-w-0 gap-5">
      <header className="grid gap-1">
        <h1 className="page-title">{group.name}</h1>
        <p className="text-sm text-muted-foreground">{t('lobby.title')}</p>
        <p className="flex flex-wrap items-center gap-2 text-sm">
          {slot?.session === 'live' && (
            <span className="inline-flex min-h-7 items-center gap-2 rounded-sm bg-foreground px-3 font-bold text-background before:size-2 before:rounded-full before:bg-pink">
              {t('live')}
            </span>
          )}
          {when}
        </p>
      </header>
      {state.error && <JoinRefusal code={state.error} groupId={group.id} onRetry={onJoin} />}
      <DeviceCheck local={local} name={name} />
      <p className="text-sm">{t('lobby.nameNote', { name })}</p>
      <NotRecorded />
      <div className="flex flex-wrap gap-2">
        <Button
          size="lg"
          disabled={joining || local.status === 'asking'}
          aria-busy={joining}
          onClick={onJoin}
        >
          {joining ? t('lobby.joining') : t('lobby.join')}
        </Button>
        <Button asChild variant="outline" size="lg">
          <Link href={`/groups/${group.id}`}>{t('actions.group')}</Link>
        </Button>
      </div>
    </section>
  );
}

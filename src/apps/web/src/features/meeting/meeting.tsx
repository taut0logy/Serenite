'use client';

import { useCallback, useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { authClient } from '@/features/auth/auth-client';
import { loadGroup } from '@/features/groups/groups-api';
import { groupProblemKey, problemCode } from '@/features/groups/problem-message';
import { useLoad } from '@/features/groups/use-load';
import { useRouter } from '@/i18n/navigation';
import { Lobby } from './lobby';
import { Room } from './room';
import { TerminalScreen } from './terminal-screen';
import { useLocalMedia } from './use-local-media';
import { useMeeting } from './use-meeting';
import { WaitingScreen } from './waiting-screen';

const shownName = (name: string | undefined) => name?.trim().split(/\s+/)[0]?.slice(0, 40);

export function Meeting({ groupId, occurrenceId }: { groupId: string; occurrenceId: string }) {
  const t = useTranslations('meeting');
  const tg = useTranslations('groups');
  const router = useRouter();
  const session = authClient.useSession();
  const run = useCallback(() => loadGroup(groupId), [groupId]);
  const group = useLoad(run);
  const local = useLocalMedia();
  const meeting = useMeeting(occurrenceId, local);
  const { start } = local;
  const { resume } = meeting;
  useEffect(() => {
    void start();
  }, [start]);
  const resumed = useRef(false);
  useEffect(() => {
    if (resumed.current) return;
    resumed.current = true;
    void resume();
    return () => {
      resumed.current = false;
    };
  }, [resume]);

  if (group.status === 'loading') return <LoadingStatus />;
  if (group.status === 'failed' || !group.data)
    return (
      <LoadFailed
        message={`${t('loadFailed')} ${tg(groupProblemKey(problemCode(group.failure)))}`}
        onRetry={() => void group.reload()}
      />
    );
  const name = shownName(session.data?.user.name) ?? t('lobby.fallbackName');
  const { state } = meeting;
  const leaveWaiting = async () => {
    await meeting.leave();
    router.push(`/groups/${groupId}`);
  };

  switch (state.phase) {
    case 'waiting':
      return (
        <WaitingScreen
          state={state}
          local={local}
          name={name}
          hosted={group.data.hasFacilitator}
          groupId={groupId}
          onLeave={() => void leaveWaiting()}
          onRetry={() => void meeting.join()}
        />
      );
    case 'room':
      return (
        <Room
          state={state}
          tracks={meeting.tracks}
          local={local}
          meeting={meeting}
          groupId={groupId}
          groupName={group.data.name}
        />
      );
    case 'terminal':
      return (
        <TerminalScreen
          reason={state.terminal ?? 'removed'}
          groupId={groupId}
          onAskAgain={() => {
            if (local.status === 'idle') void local.start();
            void meeting.askAgain();
          }}
        />
      );
    default:
      return (
        <Lobby
          group={group.data}
          occurrenceId={occurrenceId}
          local={local}
          state={state}
          name={name}
          onJoin={() => void meeting.join()}
        />
      );
  }
}

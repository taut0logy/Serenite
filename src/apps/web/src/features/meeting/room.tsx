'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useRouter } from '@/i18n/navigation';
import { AudioSink } from './audio-unlock';
import { ControlBar } from './control-bar';
import { EndDialog } from './end-dialog';
import { LeaveDialog } from './leave-dialog';
import type { MeetingState } from './meeting-reducer';
import { NotRecorded } from './not-recorded';
import { TimeNotice } from './time-notice';
import type { useMeeting } from './use-meeting';
import type { LocalMedia } from './use-local-media';
import { VideoGrid } from './video-grid';
import { VideoTile } from './video-tile';
import { WaitingPanel } from './waiting-panel';

type Meeting = ReturnType<typeof useMeeting>;

export function Room({
  state,
  tracks,
  local,
  meeting,
  groupId,
  groupName,
}: {
  state: MeetingState;
  tracks: Meeting['tracks'];
  local: LocalMedia;
  meeting: Meeting;
  groupId: string;
  groupName: string;
}) {
  const t = useTranslations('meeting.room');
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);
  const [ending, setEnding] = useState(false);
  const [pending, setPending] = useState(false);
  const facilitator = state.self?.role === 'facilitator';
  const canShare =
    facilitator &&
    typeof navigator.mediaDevices?.getDisplayMedia === 'function' &&
    !window.matchMedia('(pointer: coarse)').matches;
  const sounds = state.consumers.flatMap((c) =>
    c.kind === 'audio' && tracks[c.id] ? [tracks[c.id]!] : [],
  );

  const exit = async (action: () => Promise<void>) => {
    setPending(true);
    await action();
    router.push(`/groups/${groupId}`);
  };

  return (
    <section className="grid min-w-0 gap-3">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-semibold [overflow-wrap:anywhere]">{groupName}</h1>
        <NotRecorded />
      </header>
      {state.reconnecting && (
        <Alert role="status">
          <AlertDescription className="text-foreground">{t('reconnectingBanner')}</AlertDescription>
        </Alert>
      )}
      <TimeNotice notice={state.notice} />
      {(facilitator || !state.hosted) && (
        <WaitingPanel
          waiting={state.waiting}
          onAdmit={meeting.admit}
          onDeny={meeting.deny}
          onAdmitAll={meeting.admitAll}
        />
      )}
      <VideoGrid state={state} tracks={tracks} onViewport={meeting.setViewport} />
      {state.self && (
        <VideoTile
          name={t('you')}
          stream={local.tracks.video && local.camOn ? local.stream : null}
          mirrored
          micOff={!local.micOn || !local.tracks.audio}
          className="w-36 justify-self-end"
        />
      )}
      <AudioSink tracks={sounds} />
      <ControlBar
        local={local}
        canShare={canShare}
        sharing={state.self?.sharing ?? false}
        onShare={() => void (state.self?.sharing ? meeting.stopShare() : meeting.startShare())}
        onLeave={() => setLeaving(true)}
      />
      <LeaveDialog
        open={leaving}
        onOpenChange={setLeaving}
        facilitator={facilitator}
        pending={pending}
        onLeave={() => void exit(meeting.leave)}
        onEnd={() => {
          setLeaving(false);
          setEnding(true);
        }}
      />
      <EndDialog
        open={ending}
        onOpenChange={setEnding}
        pending={pending}
        onConfirm={() => void exit(meeting.end)}
      />
    </section>
  );
}

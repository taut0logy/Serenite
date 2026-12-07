'use client';

import { useEffect, useState } from 'react';
import { ChartNoAxesColumnIcon, MessageSquareIcon, UsersIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useRouter } from '@/i18n/navigation';
import { AudioSink } from './audio-unlock';
import { ChatPanel } from './chat-panel';
import { ControlBar } from './control-bar';
import { EndDialog } from './end-dialog';
import { HandButton } from './hand-button';
import { LeaveDialog } from './leave-dialog';
import type { MeetingState } from './meeting-reducer';
import { MutedToast } from './muted-toast';
import { NotRecorded } from './not-recorded';
import { ParticipantsPanel } from './participants-panel';
import { PollComposer } from './poll-composer';
import { PollPanel } from './poll-panel';
import { ReactionFloat, ReactionMenu } from './reactions';
import { ReconnectBanner } from './reconnect-banner';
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
  const tl = useTranslations('meeting.inroom');
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);
  const [ending, setEnding] = useState(false);
  const [pending, setPending] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [peopleOpen, setPeopleOpen] = useState(false);
  const [composing, setComposing] = useState(false);
  const [seen, setSeen] = useState(0);
  const { chatCount } = state;
  useEffect(() => {
    if (chatOpen) setSeen(chatCount);
  }, [chatOpen, chatCount]);
  const unread = Math.max(0, chatCount - seen);
  const { lost } = local;
  useEffect(() => {
    if (lost) toast(t(lost.kind === 'audio' ? 'micLost' : 'camLost'));
  }, [lost, t]);
  const nameOf = (id: string) => state.peers.find((p) => p.id === id)?.name ?? '';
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
      <ReconnectBanner show={state.reconnecting} />
      <TimeNotice notice={state.notice} />
      {(facilitator || !state.hosted) && (
        <WaitingPanel
          waiting={state.waiting}
          onAdmit={meeting.admit}
          onDeny={meeting.deny}
          onAdmitAll={meeting.admitAll}
        />
      )}
      {state.poll && (
        <PollPanel
          poll={state.poll}
          facilitator={facilitator}
          onVote={meeting.vote}
          onClose={meeting.closePoll}
        />
      )}
      <VideoGrid state={state} tracks={tracks} onViewport={meeting.setViewport} />
      {state.self && (
        <VideoTile
          name={t('you')}
          stream={local.tracks.video && local.camOn && !local.suspended ? local.stream : null}
          mirrored
          micOff={!local.micOn || !local.tracks.audio}
          hand={state.self.hand}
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
      >
        <HandButton
          raised={state.self?.hand ?? false}
          onToggle={() => void meeting.setHand(!state.self?.hand).catch(() => undefined)}
        />
        <ReactionMenu onReact={(emoji) => void meeting.react(emoji).catch(() => undefined)} />
        <Button
          variant="outline"
          size="icon"
          className="relative"
          aria-label={unread > 0 ? tl('chat.openUnread', { count: unread }) : tl('chat.open')}
          onClick={() => setChatOpen(true)}
        >
          <MessageSquareIcon aria-hidden />
          {unread > 0 && (
            <span
              aria-hidden
              className="absolute -end-1 -top-1 grid min-h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-xs text-primary-foreground"
            >
              {unread}
            </span>
          )}
        </Button>
        <Button
          variant="outline"
          size="icon"
          aria-label={tl('people.open')}
          onClick={() => setPeopleOpen(true)}
        >
          <UsersIcon aria-hidden />
        </Button>
        {facilitator && (
          <Button
            variant="outline"
            size="icon"
            aria-label={tl('poll.start')}
            disabled={state.poll !== null && !state.poll.closed}
            onClick={() => setComposing(true)}
          >
            <ChartNoAxesColumnIcon aria-hidden />
          </Button>
        )}
      </ControlBar>
      <ReactionFloat reactions={state.reactions} nameOf={nameOf} />
      <MutedToast state={state} onUnmute={() => local.setMic(true)} />
      <ChatPanel
        open={chatOpen}
        onOpenChange={setChatOpen}
        messages={state.chat}
        selfId={state.self?.id ?? null}
        enabled={state.chatOn}
        facilitator={facilitator}
        onSend={meeting.sendChat}
        onToggle={meeting.setChat}
      />
      <ParticipantsPanel
        open={peopleOpen}
        onOpenChange={setPeopleOpen}
        peers={state.peers}
        selfId={state.self?.id ?? null}
        handOrder={state.handOrder}
        facilitator={facilitator}
        actions={meeting}
      />
      <PollComposer open={composing} onOpenChange={setComposing} onCreate={meeting.createPoll} />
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

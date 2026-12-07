'use client';

import { useCallback, useEffect, useReducer, useRef } from 'react';
import type { ReactionEmoji } from '@serenite/contracts';
import type { Latest, MediaEvents } from './meeting-refs';
import { initialMeeting, meetingReducer } from './meeting-reducer';
import type { SignalingClient } from './signaling-client';
import type { LocalMedia } from './use-local-media';
import { useMediaTransport } from './use-media-transport';
import { useSignalingSession } from './use-signaling-session';

export function useMeeting(occurrenceId: string, local: LocalMedia) {
  const [state, dispatch] = useReducer(meetingReducer, initialMeeting);
  const client = useRef<SignalingClient | null>(null);
  const events = useRef<MediaEvents>({ ready: () => undefined, failed: () => undefined });
  const latest = useRef<Latest>({ state, local });
  useEffect(() => {
    latest.current = { state, local };
  });

  const { tracks, actions } = useMediaTransport({
    client,
    latest,
    events,
    phase: state.phase,
    local,
  });
  const { join, resume, exit, send } = useSignalingSession({
    occurrenceId,
    client,
    latest,
    events,
    dispatch,
    media: actions,
  });

  const vote = useCallback(
    async (pollId: string, option: number) => {
      await send('poll.vote', { pollId, option });
      dispatch({ type: 'voted', option });
    },
    [send],
  );

  const setViewport = useCallback(
    (visible: { producerId: string; width: number }[]) =>
      void client.current?.request('viewport', { visible, pinned: [] }).catch(() => undefined),
    [],
  );

  const { needsSync } = state;
  useEffect(() => {
    if (!needsSync) return;
    void client.current
      ?.request('room.sync', {})
      .then((snapshot) => dispatch({ type: 'snapshot', snapshot }))
      .catch(() => undefined);
  }, [needsSync]);

  const askAgain = useCallback(() => {
    dispatch({ type: 'reset' });
    return join();
  }, [join]);

  return {
    state,
    tracks,
    join,
    resume,
    askAgain,
    leave: () => exit('leave'),
    end: () => exit('end'),
    admit: (peerId: string) => send('admit', { peerId }),
    deny: (peerId: string) => send('deny', { peerId }),
    admitAll: () => send('admitAll', {}),
    sendChat: (text: string) => send('chat.send', { text }),
    setChat: (enabled: boolean) => send('chat.toggle', { enabled }),
    react: (emoji: ReactionEmoji) => send('reaction.send', { emoji }),
    setHand: (raised: boolean) => send('hand.set', { raised }),
    createPoll: (question: string, options: string[]) => send('poll.create', { question, options }),
    vote,
    closePoll: (pollId: string) => send('poll.close', { pollId }),
    mute: (peerId: string, kind: 'mic' | 'cam') => send('mute', { peerId, kind }),
    askUnmute: (peerId: string) => send('askUnmute', { peerId }),
    remove: (peerId: string) => send('remove', { peerId }),
    setViewport,
    startShare: actions.startShare,
    stopShare: actions.stopShare,
  };
}

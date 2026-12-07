'use client';

import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import type { ClientRequest, HelloReply, ReactionEmoji, ServerNotice } from '@serenite/contracts';
import { redirectIfUnauthorized } from '@/features/auth/unauthorized';
import { mintJoinToken } from '@/features/groups/groups-api';
import { problemCode } from '@/features/groups/problem-message';
import { createMediaSession, type MediaSession } from './media-session';
import { initialMeeting, meetingReducer, type TerminalView } from './meeting-reducer';
import { nextDelay, shouldResume, terminalOfClose } from './reconnect';
import { clearPass, loadPass, savePass } from './session-pass-store';
import { createSignalingClient, MeetError, type SignalingClient } from './signaling-client';
import type { LocalMedia } from './use-local-media';

type Producer = Awaited<ReturnType<MediaSession['publish']>>;
type Credential = { joinToken: string } | { sessionPass: string };

const FATAL = ['meet.session_invalid', 'meet.meeting_ended', 'meet.token_invalid'];

const wsUrl = () =>
  `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/v1/meet/ws`;

export function useMeeting(occurrenceId: string, local: LocalMedia) {
  const [state, dispatch] = useReducer(meetingReducer, initialMeeting);
  const [tracks, setTracks] = useState<Record<string, MediaStreamTrack>>({});
  const client = useRef<SignalingClient | null>(null);
  const media = useRef<MediaSession | null>(null);
  const caps = useRef<Record<string, unknown>>({});
  const mediaReady = useRef<Promise<unknown>>(Promise.resolve());
  const lane = useRef<Promise<unknown>>(Promise.resolve());
  const pubs = useRef<Partial<Record<'mic' | 'cam' | 'screen', Producer>>>({});
  const done = useRef(false);
  const busy = useRef(false);
  const retrying = useRef(false);
  const mediaRetried = useRef(false);
  const wake = useRef<() => void>(() => undefined);
  const mediaFailed = useRef<() => void>(() => undefined);
  const [epoch, setEpoch] = useState(0);
  const latest = useRef({ state, local });
  useEffect(() => {
    latest.current = { state, local };
  });

  const teardown = useCallback(() => {
    done.current = true;
    media.current?.close();
    media.current = null;
    pubs.current = {};
    client.current?.close();
    client.current = null;
    setTracks({});
  }, []);

  const finish = useCallback(
    (reason: TerminalView) => {
      clearPass(occurrenceId);
      teardown();
      if (reason !== 'denied') latest.current.local.stop();
    },
    [occurrenceId, teardown],
  );

  const queue = useCallback((job: () => Promise<unknown>) => {
    lane.current = lane.current.then(job).catch(() => undefined);
  }, []);

  const syncProducer = useCallback(async (source: 'mic' | 'cam') => {
    const m = media.current;
    const c = client.current;
    if (!m || !c || latest.current.state.phase !== 'room') return;
    await mediaReady.current;
    const { tracks: own, micOn, camOn } = latest.current.local;
    const track = source === 'mic' ? own.audio : own.video;
    const on = source === 'mic' ? micOn : camOn;
    const current = pubs.current[source];
    if (!track) {
      if (current) {
        delete pubs.current[source];
        current.close();
        await c.request('producer.close', { producerId: current.id }).catch(() => undefined);
      }
      return;
    }
    if (!current) {
      if (on) pubs.current[source] = await m.publish(track, source);
      return;
    }
    if (current.track !== track) await current.replaceTrack({ track });
    if (on && current.paused) {
      current.resume();
      await c.request('producer.resume', { producerId: current.id });
    } else if (!on && !current.paused) {
      current.pause();
      await c.request('producer.pause', { producerId: current.id });
    }
  }, []);

  const startMedia = useCallback(
    (c: SignalingClient, routerCaps: Record<string, unknown>, ice: Record<string, unknown>[]) => {
      media.current?.close();
      const m = createMediaSession(c);
      media.current = m;
      pubs.current = {};
      const ready = (async () => {
        const rtpCapabilities = await m.load(routerCaps, ice);
        await c.request('ready', { rtpCapabilities });
        await m.recvTransport();
      })();
      mediaReady.current = ready;
      setEpoch((e) => e + 1);
      ready.then(
        () => {
          if (client.current === c) mediaRetried.current = false;
        },
        () => {
          if (client.current === c) mediaFailed.current();
        },
      );
    },
    [],
  );

  const attach = useCallback(
    (c: SignalingClient, reply: HelloReply) => {
      if (reply.sessionPass) savePass(occurrenceId, reply.sessionPass);
      caps.current = reply.routerRtpCapabilities;
      if (reply.state === 'waiting' || !reply.snapshot) {
        dispatch({ type: 'waiting', peerId: reply.peerId });
        return;
      }
      startMedia(c, reply.routerRtpCapabilities, reply.iceServers);
      dispatch({ type: 'snapshot', snapshot: reply.snapshot, peerId: reply.peerId });
    },
    [occurrenceId, startMedia],
  );

  const consume = useCallback(
    async (p: Extract<ServerNotice, { notice: 'consumer.new' }>['data']) => {
      const m = media.current;
      const c = client.current;
      if (!m || !c) return;
      await mediaReady.current;
      const consumer = await m.consume(p);
      setTracks((t) => ({ ...t, [consumer.id]: consumer.track }));
      await c.request('consumer.resume', { consumerId: consumer.id });
    },
    [],
  );

  const connectRef = useRef<(credential: Credential) => Promise<void>>(() =>
    Promise.reject(new Error('not ready')),
  );

  const reconnect = useCallback(async () => {
    if (retrying.current) return;
    retrying.current = true;
    dispatch({ type: 'reconnecting', on: true });
    media.current?.close();
    pubs.current = {};
    setTracks({});
    let fatal: string | null = null;
    for (let attempt = 0; ; attempt++) {
      await new Promise<void>((resolve) => {
        const timer = window.setTimeout(resolve, nextDelay(attempt));
        wake.current = () => {
          window.clearTimeout(timer);
          resolve();
        };
      });
      const pass = loadPass(occurrenceId);
      if (done.current || !pass) break;
      try {
        await connectRef.current({ sessionPass: pass });
        retrying.current = false;
        return;
      } catch (error) {
        if (error instanceof MeetError && FATAL.includes(error.code)) {
          fatal = error.code;
          break;
        }
      }
    }
    retrying.current = false;
    if (done.current) return;
    const reason =
      fatal === 'meet.meeting_ended'
        ? 'ended'
        : fatal === 'meet.session_invalid'
          ? 'session_invalid'
          : 'media_failed';
    dispatch({ type: 'terminal', reason });
    finish(reason);
  }, [finish, occurrenceId]);

  useEffect(() => {
    mediaFailed.current = () => {
      if (mediaRetried.current) {
        dispatch({ type: 'terminal', reason: 'media_failed' });
        finish('media_failed');
        return;
      }
      mediaRetried.current = true;
      void reconnect();
    };
  }, [finish, reconnect]);

  const onClose = useCallback(
    (c: SignalingClient, code: number, closeReason: string) => {
      if (c !== client.current || done.current || retrying.current) return;
      const { phase } = latest.current.state;
      if (phase !== 'room' && phase !== 'waiting') return;
      const reason = terminalOfClose(code, closeReason);
      if (reason) {
        dispatch({ type: 'terminal', reason });
        finish(reason);
      } else if (phase === 'waiting') dispatch({ type: 'refused', code: 'meet.unavailable' });
      else if (code === 1011) mediaFailed.current();
      else if (shouldResume(code, closeReason)) void reconnect();
      else {
        dispatch({ type: 'terminal', reason: 'media_failed' });
        finish('media_failed');
      }
    },
    [finish, reconnect],
  );

  const onNotice = useCallback(
    (n: ServerNotice) => {
      if (n.notice === 'terminal' && n.data.reason === 'media_failed') {
        mediaFailed.current();
        return;
      }
      dispatch({ type: 'notice', notice: n });
      switch (n.notice) {
        case 'admitted':
          savePass(occurrenceId, n.data.sessionPass);
          if (client.current) startMedia(client.current, caps.current, n.data.iceServers);
          break;
        case 'consumer.new':
          void consume(n.data).catch(() => undefined);
          break;
        case 'consumer.closed':
          media.current?.closeConsumer(n.data.consumerId);
          setTracks((all) =>
            Object.fromEntries(Object.entries(all).filter(([id]) => id !== n.data.consumerId)),
          );
          break;
        case 'muted':
          if (n.data.kind === 'mic') latest.current.local.setMic(false);
          else void latest.current.local.setCam(false);
          break;
        case 'terminal':
          finish(n.data.reason);
          break;
      }
    },
    [consume, finish, occurrenceId, startMedia],
  );

  const connect = useCallback(
    async (credential: Credential) => {
      client.current?.close();
      const c = createSignalingClient(wsUrl());
      client.current = c;
      c.onNotice(onNotice);
      c.onClose((code, reason) => onClose(c, code, reason));
      attach(c, await c.request('hello', credential));
    },
    [attach, onClose, onNotice],
  );
  useEffect(() => {
    connectRef.current = connect;
  }, [connect]);

  const open = useCallback(async () => {
    const pass = loadPass(occurrenceId);
    if (pass) {
      try {
        await connect({ sessionPass: pass });
        return;
      } catch (error) {
        if (!(error instanceof MeetError) || !FATAL.includes(error.code)) throw error;
        clearPass(occurrenceId);
      }
    }
    for (let attempt = 0; ; attempt++) {
      const { token } = await mintJoinToken(occurrenceId);
      try {
        await connect({ joinToken: token });
        return;
      } catch (error) {
        const again =
          error instanceof MeetError &&
          (error.code === 'meet.token_expired' || error.code === 'meet.token_used');
        if (!again || attempt > 0) throw error;
      }
    }
  }, [connect, occurrenceId]);

  const join = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    done.current = false;
    dispatch({ type: 'joining' });
    try {
      await open();
    } catch (error) {
      redirectIfUnauthorized(error);
      client.current?.close();
      client.current = null;
      dispatch({ type: 'refused', code: problemCode(error) ?? 'meet.unavailable' });
    } finally {
      busy.current = false;
    }
  }, [open]);

  const resume = useCallback(async () => {
    const pass = loadPass(occurrenceId);
    if (!pass || busy.current) return;
    busy.current = true;
    done.current = false;
    dispatch({ type: 'joining' });
    try {
      await connect({ sessionPass: pass });
    } catch (error) {
      if (error instanceof MeetError && FATAL.includes(error.code)) clearPass(occurrenceId);
      client.current?.close();
      client.current = null;
      dispatch({ type: 'reset' });
    } finally {
      busy.current = false;
    }
  }, [connect, occurrenceId]);

  const leave = useCallback(async () => {
    done.current = true;
    await client.current?.request('leave', {}).catch(() => undefined);
    clearPass(occurrenceId);
    teardown();
    latest.current.local.stop();
  }, [occurrenceId, teardown]);

  const end = useCallback(async () => {
    done.current = true;
    await client.current?.request('end', {}).catch(() => undefined);
    clearPass(occurrenceId);
    teardown();
    latest.current.local.stop();
  }, [occurrenceId, teardown]);

  const send = useCallback(
    <M extends ClientRequest['method']>(
      method: M,
      data: Extract<ClientRequest, { method: M }>['data'],
    ) =>
      client.current?.request(method, data as never) ??
      Promise.reject(new MeetError('meet.unavailable')),
    [],
  );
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

  const stopShare = useCallback(async () => {
    const p = pubs.current.screen;
    delete pubs.current.screen;
    if (!p) return;
    p.track?.stop();
    p.close();
    await client.current?.request('producer.close', { producerId: p.id }).catch(() => undefined);
  }, []);

  const startShare = useCallback(async () => {
    const m = media.current;
    if (!m || pubs.current.screen) return;
    try {
      const display = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const track = display.getVideoTracks()[0]!;
      track.onended = () => void stopShare();
      pubs.current.screen = await m.publish(track, 'screen');
    } catch {
      return;
    }
  }, [stopShare]);

  const { phase, needsSync } = state;
  const { tracks: own, micOn, camOn } = local;
  useEffect(() => {
    if (phase !== 'room') return;
    queue(() => syncProducer('mic'));
  }, [phase, epoch, own.audio, micOn, queue, syncProducer]);
  useEffect(() => {
    if (phase !== 'room') return;
    queue(() => syncProducer('cam'));
  }, [phase, epoch, own.video, camOn, queue, syncProducer]);

  useEffect(() => {
    if (!needsSync) return;
    void client.current
      ?.request('room.sync', {})
      .then((snapshot) => dispatch({ type: 'snapshot', snapshot }))
      .catch(() => undefined);
  }, [needsSync]);

  useEffect(() => {
    const down = () => {
      if (latest.current.state.phase === 'room') void reconnect();
    };
    const up = () => wake.current();
    window.addEventListener('offline', down);
    window.addEventListener('online', up);
    return () => {
      window.removeEventListener('offline', down);
      window.removeEventListener('online', up);
    };
  }, [reconnect]);

  useEffect(() => teardown, [teardown]);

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
    leave,
    end,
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
    startShare,
    stopShare,
  };
}

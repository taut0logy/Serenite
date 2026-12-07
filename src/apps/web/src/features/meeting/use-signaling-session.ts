'use client';

import { useCallback, useEffect, useRef, type Dispatch, type RefObject } from 'react';
import type { ClientRequest, HelloReply, ServerNotice } from '@serenite/contracts';
import { redirectIfUnauthorized } from '@/features/auth/unauthorized';
import { problemCode } from '@/features/groups/problem-message';
import type { Latest, MediaEvents } from './meeting-refs';
import type { MeetingAction, TerminalView } from './meeting-reducer';
import { FATAL, openSession, type Credential } from './open-session';
import { nextDelay, shouldResume, terminalOfClose } from './reconnect';
import { clearPass, loadPass, savePass } from './session-pass-store';
import { createSignalingClient, MeetError, type SignalingClient } from './signaling-client';
import type { MediaActions } from './use-media-transport';

const wsUrl = () =>
  `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/v1/meet/ws`;

interface Options {
  occurrenceId: string;
  client: RefObject<SignalingClient | null>;
  latest: RefObject<Latest>;
  events: RefObject<MediaEvents>;
  dispatch: Dispatch<MeetingAction>;
  media: MediaActions;
}

export function useSignalingSession({
  occurrenceId,
  client,
  latest,
  events,
  dispatch,
  media,
}: Options) {
  const caps = useRef<Record<string, unknown>>({});
  const done = useRef(false);
  const busy = useRef(false);
  const retrying = useRef(false);
  const mediaRetried = useRef(false);
  const wake = useRef<() => void>(() => undefined);
  const mediaFailed = useRef<() => void>(() => undefined);
  const connectRef = useRef<(credential: Credential) => Promise<void>>(() =>
    Promise.reject(new Error('not ready')),
  );

  const teardown = useCallback(() => {
    done.current = true;
    media.stop();
    client.current?.close();
    client.current = null;
  }, [client, media]);

  const finish = useCallback(
    (reason: TerminalView) => {
      clearPass(occurrenceId);
      teardown();
      if (reason !== 'denied') latest.current.local.stop();
    },
    [latest, occurrenceId, teardown],
  );

  const attach = useCallback(
    (c: SignalingClient, reply: HelloReply) => {
      if (reply.sessionPass) savePass(occurrenceId, reply.sessionPass);
      caps.current = reply.routerRtpCapabilities;
      if (reply.state === 'waiting' || !reply.snapshot) {
        dispatch({ type: 'waiting', peerId: reply.peerId });
        return;
      }
      media.start(c, reply.routerRtpCapabilities, reply.iceServers);
      dispatch({ type: 'snapshot', snapshot: reply.snapshot, peerId: reply.peerId });
    },
    [dispatch, media, occurrenceId],
  );

  const reconnect = useCallback(async () => {
    if (retrying.current) return;
    retrying.current = true;
    dispatch({ type: 'reconnecting', on: true });
    media.drop();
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
  }, [dispatch, finish, media, occurrenceId]);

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
    events.current = {
      ready: () => {
        mediaRetried.current = false;
      },
      failed: () => mediaFailed.current(),
    };
  }, [dispatch, events, finish, reconnect]);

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
    [client, dispatch, finish, latest, reconnect],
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
          if (client.current) media.start(client.current, caps.current, n.data.iceServers);
          break;
        case 'consumer.new':
          void media.consume(n.data).catch(() => undefined);
          break;
        case 'consumer.closed':
          media.closeConsumer(n.data.consumerId);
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
    [client, dispatch, finish, latest, media, occurrenceId],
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
    [attach, client, onClose, onNotice],
  );
  useEffect(() => {
    connectRef.current = connect;
  }, [connect]);

  const join = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    done.current = false;
    dispatch({ type: 'joining' });
    try {
      await openSession(occurrenceId, connect);
    } catch (error) {
      redirectIfUnauthorized(error);
      client.current?.close();
      client.current = null;
      dispatch({ type: 'refused', code: problemCode(error) ?? 'meet.unavailable' });
    } finally {
      busy.current = false;
    }
  }, [client, connect, dispatch, occurrenceId]);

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
  }, [client, connect, dispatch, occurrenceId]);

  const exit = useCallback(
    async (method: 'leave' | 'end') => {
      done.current = true;
      await client.current?.request(method, {}).catch(() => undefined);
      clearPass(occurrenceId);
      teardown();
      latest.current.local.stop();
    },
    [client, latest, occurrenceId, teardown],
  );

  const send = useCallback(
    <M extends ClientRequest['method']>(
      method: M,
      data: Extract<ClientRequest, { method: M }>['data'],
    ) =>
      client.current?.request(method, data as never) ??
      Promise.reject(new MeetError('meet.unavailable')),
    [client],
  );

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
  }, [latest, reconnect]);

  useEffect(() => teardown, [teardown]);

  return { join, resume, exit, send };
}

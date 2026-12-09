'use client';

import { useCallback, useEffect, useReducer, useRef, useState, type MutableRefObject } from 'react';
import type { Bytes } from '@serenite/crypto';
import { accessToken } from '@/lib/api';
import { ApiProblem } from '@/features/vault/api-problem';
import { diaryApi } from '../diary/diary-api';
import { localToday } from '../diary/dates';
import { companionApi, type Persona } from './companion-api';
import type { Line, Notebook } from './companion-codec';
import { initialState, reduce } from './conversation-state';
import { diaryContext, type DiaryContext } from './diary-context';
import { followUps } from './follow-ups';
import {
  CLOSE_REPLACED,
  CLOSE_UNAUTHORIZED,
  liveUrl,
  openLive,
  type LiveClient,
  type ServerFrame,
} from './live-client';
import { runMemoryPass } from './memory-pass';
import { clampStart, CLOSE_TOO_BIG } from './start-clamp';
import { saveLine } from './transcript-store';
import { openVoiceIO, voiceSupported, type VoiceIO } from './voice-io';

export interface NotebookRef {
  book: Notebook;
  revision: number | null;
}

export type VoiceState = 'off' | 'starting' | 'on';
export type VoiceNotice = 'denied' | 'unavailable';

export type MemoryState = 'idle' | 'running' | 'done' | 'failed';

const HISTORY = 20;
const expired = (error: unknown) => error instanceof ApiProblem && error.status === 401;

export function useConversation(
  userId: string,
  key: Bytes,
  persona: Persona,
  notebook: MutableRefObject<NotebookRef>,
) {
  const [state, dispatch] = useReducer(reduce, initialState);
  const [memory, setMemory] = useState<MemoryState>('idle');
  const client = useRef<LiveClient | null>(null);
  const conversationId = useRef<string | null>(null);
  const diary = useRef<DiaryContext | undefined | null>(null);
  const lines = useRef<Line[]>([]);
  const seq = useRef(0);
  const unsent = useRef<string | null>(null);
  const reply = useRef('');
  const answered = useRef(false);
  const refreshed = useRef(false);
  const io = useRef<VoiceIO | null>(null);
  const mode = useRef<'text' | 'voice'>('text');
  const [voice, setVoice] = useState<VoiceState>('off');
  const [caption, setCaption] = useState('');
  const [mouth, setMouth] = useState(false);
  const [notice, setNotice] = useState<VoiceNotice | null>(null);
  const [canVoice, setCanVoice] = useState(false);
  const connectRef = useRef<() => Promise<void>>(() => Promise.resolve());

  const stopIo = useCallback(() => {
    io.current?.close();
    io.current = null;
    mode.current = 'text';
    setVoice('off');
    setCaption('');
    setMouth(false);
  }, []);

  const leaveVoice = useCallback(() => {
    stopIo();
    client.current?.close();
    client.current = null;
    dispatch({ type: 'phase', phase: 'idle' });
  }, [stopIo]);

  const persist = useCallback(
    async (user: string, assistant: string) => {
      const id = conversationId.current;
      if (!id) return;
      for (const line of [
        { role: 'user', text: user },
        { role: 'assistant', text: assistant },
      ] as Line[]) {
        lines.current.push(line);
        try {
          await saveLine(companionApi, key, userId, id, seq.current++, line);
        } catch (cause) {
          if (expired(cause)) dispatch({ type: 'phase', phase: 'expired' });
        }
      }
    },
    [key, userId],
  );

  const onFrame = useCallback(
    (frame: ServerFrame) => {
      if (frame.type === 'ready') {
        refreshed.current = false;
        io.current?.setStreaming(true);
      }
      if (frame.type === 'transcript') {
        if (!frame.final) return setCaption(frame.text);
        setCaption('');
        dispatch({ type: 'send', id: crypto.randomUUID(), text: frame.text });
        unsent.current = frame.text;
        answered.current = false;
        return;
      }
      if (frame.type === 'error' && frame.code === 'assistant.voice_unavailable') {
        dispatch({ type: 'frame', frame });
        return leaveVoice();
      }
      if (frame.type === 'reply_start') {
        reply.current = '';
        answered.current = true;
      }
      if (frame.type === 'reply_delta') reply.current += frame.text;
      if (frame.type === 'reply_end' && unsent.current !== null) {
        void persist(unsent.current, reply.current);
        unsent.current = null;
      }
      if (frame.type === 'error') unsent.current = null;
      dispatch({ type: 'frame', frame });
    },
    [persist, leaveVoice],
  );

  const onClose = useCallback(
    (code: number) => {
      stopIo();
      client.current = null;
      if (code === CLOSE_REPLACED) return dispatch({ type: 'phase', phase: 'replaced' });
      if (code === CLOSE_TOO_BIG) {
        dispatch({ type: 'phase', phase: 'lost' });
        return dispatch({ type: 'frame', frame: { type: 'error', code: 'assistant.too_large' } });
      }
      if (code !== CLOSE_UNAUTHORIZED || refreshed.current)
        return dispatch({ type: 'phase', phase: code === CLOSE_UNAUTHORIZED ? 'expired' : 'lost' });
      refreshed.current = true;
      accessToken().then(
        () => void connectRef.current(),
        (cause) => dispatch({ type: 'phase', phase: expired(cause) ? 'expired' : 'lost' }),
      );
    },
    [stopIo],
  );

  const connect = useCallback(async () => {
    dispatch({ type: 'phase', phase: 'connecting' });
    try {
      conversationId.current ??= await companionApi.createConversation();
      const today = localToday();
      if (diary.current === null)
        diary.current = persona.diaryLink
          ? await diaryContext(diaryApi, key, userId, today)
          : undefined;
      const live = openLive({
        url: liveUrl(location),
        token: accessToken,
        onFrame,
        onClose,
        onAudio: (audio) => io.current?.push(audio),
      });
      client.current = live;
      live.start(
        conversationId.current,
        clampStart({
          notebook: notebook.current.book,
          ...(diary.current && { diary: diary.current }),
          followUps: followUps(notebook.current.book, today),
          history: lines.current.slice(-HISTORY),
        }),
        mode.current,
      );
      if (mode.current === 'text' && unsent.current !== null && !answered.current)
        live.sendText(crypto.randomUUID(), unsent.current);
    } catch (cause) {
      dispatch({ type: 'phase', phase: expired(cause) ? 'expired' : 'lost' });
    }
  }, [key, userId, persona.diaryLink, notebook, onFrame, onClose]);
  connectRef.current = connect;

  const send = useCallback(
    (text: string) => {
      dispatch({ type: 'send', id: crypto.randomUUID(), text });
      unsent.current = text;
      answered.current = false;
      if (client.current) client.current.sendText(crypto.randomUUID(), text);
      else void connect();
    },
    [connect],
  );

  const reconnect = useCallback(() => {
    refreshed.current = false;
    void connect();
  }, [connect]);

  const finish = useCallback(async () => {
    const id = conversationId.current;
    if (!id) return;
    setMemory('running');
    try {
      const out = await runMemoryPass({
        api: companionApi,
        key,
        userId,
        conversationId: id,
        transcript: lines.current,
        notebook: notebook.current.book,
        revision: notebook.current.revision,
      });
      if (out.kind === 'saved') notebook.current = { book: out.notebook, revision: out.revision };
      setMemory('done');
    } catch (cause) {
      if (expired(cause)) dispatch({ type: 'phase', phase: 'expired' });
      setMemory('failed');
    }
  }, [key, userId, notebook]);

  const startVoice = useCallback(async () => {
    if (!voiceSupported() || io.current) return;
    setNotice(null);
    setVoice('starting');
    try {
      io.current = await openVoiceIO({
        onPcm: (pcm) => client.current?.sendAudio(pcm),
        onBarge: () => {
          unsent.current = null;
          client.current?.bargeIn();
          dispatch({ type: 'phase', phase: 'ready' });
        },
        onMouth: setMouth,
      });
    } catch (cause) {
      setNotice(
        cause instanceof DOMException && cause.name === 'NotAllowedError'
          ? 'denied'
          : 'unavailable',
      );
      setVoice('off');
      return;
    }
    client.current?.close();
    client.current = null;
    mode.current = 'voice';
    await connect();
    setVoice('on');
  }, [connect]);

  const end = useCallback(() => {
    stopIo();
    client.current?.end();
    client.current?.close();
    client.current = null;
    dispatch({ type: 'phase', phase: 'ended' });
    void finish();
  }, [finish]);

  const notNow = useCallback(() => {
    client.current?.notNow();
    dispatch({ type: 'not_now' });
  }, []);

  const restart = useCallback(() => {
    conversationId.current = null;
    lines.current = [];
    seq.current = 0;
    unsent.current = null;
    answered.current = false;
    setMemory('idle');
    dispatch({ type: 'reset' });
  }, []);

  useEffect(() => setCanVoice(voiceSupported()), []);

  useEffect(
    () => () => {
      io.current?.close();
      client.current?.close();
      client.current = null;
    },
    [],
  );

  return {
    state,
    memory,
    send,
    reconnect,
    end,
    finish,
    notNow,
    restart,
    voice: {
      state: voice,
      caption,
      mouth,
      notice,
      available: canVoice,
      start: startVoice,
      stop: leaveVoice,
    },
    hasUnsent: () => unsent.current !== null,
  };
}

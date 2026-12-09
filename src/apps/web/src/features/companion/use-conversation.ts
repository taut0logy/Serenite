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
import { saveLine } from './transcript-store';

export interface NotebookRef {
  book: Notebook;
  revision: number | null;
}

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
  const connectRef = useRef<() => Promise<void>>(() => Promise.resolve());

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
      if (frame.type === 'ready') refreshed.current = false;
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
    [persist],
  );

  const onClose = useCallback((code: number) => {
    client.current = null;
    if (code === CLOSE_REPLACED) return dispatch({ type: 'phase', phase: 'replaced' });
    if (code !== CLOSE_UNAUTHORIZED || refreshed.current)
      return dispatch({ type: 'phase', phase: code === CLOSE_UNAUTHORIZED ? 'expired' : 'lost' });
    refreshed.current = true;
    accessToken().then(
      () => void connectRef.current(),
      (cause) => dispatch({ type: 'phase', phase: expired(cause) ? 'expired' : 'lost' }),
    );
  }, []);

  const connect = useCallback(async () => {
    dispatch({ type: 'phase', phase: 'connecting' });
    try {
      conversationId.current ??= await companionApi.createConversation();
      const today = localToday();
      if (diary.current === null)
        diary.current = persona.diaryLink
          ? await diaryContext(diaryApi, key, userId, today)
          : undefined;
      const live = openLive({ url: liveUrl(location), token: accessToken, onFrame, onClose });
      client.current = live;
      live.start(conversationId.current, {
        notebook: notebook.current.book,
        ...(diary.current && { diary: diary.current }),
        followUps: followUps(notebook.current.book, today),
        history: lines.current.slice(-HISTORY),
      });
      if (unsent.current !== null && !answered.current)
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

  const end = useCallback(() => {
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

  useEffect(
    () => () => {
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
    hasUnsent: () => unsent.current !== null,
  };
}

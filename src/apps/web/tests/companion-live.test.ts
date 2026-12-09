import { expect, test, vi } from 'vitest';
import {
  initialState,
  reduce,
  type ConversationState,
} from '../src/features/companion/conversation-state';
import { wordsLeft } from '../src/features/companion/countdown-words';
import { clampStart } from '../src/features/companion/start-clamp';
import { openLive, parseFrame, type ServerFrame } from '../src/features/companion/live-client';

const frame = (f: object) => parseFrame(JSON.stringify(f));
const apply = (frames: ServerFrame[], from: ConversationState = initialState) =>
  frames.reduce((s, f) => reduce(s, { type: 'frame', frame: f }), from);

test('frames are validated and junk is dropped', () => {
  expect(frame({ type: 'reply_start', turnId: 't1', expression: 'warm' })).toEqual({
    type: 'reply_start',
    turnId: 't1',
    expression: 'warm',
  });
  expect(frame({ type: 'reply_start', turnId: 't1', expression: 'grinning' })).toBeNull();
  expect(frame({ type: 'reply_replace', turnId: 't1', text: 'x' })).toBeNull();
  expect(parseFrame('not json')).toBeNull();
});

test('a reply streams into one assistant message and ends listening', () => {
  const s = apply(
    [
      { type: 'ready' },
      { type: 'reply_start', turnId: 't1', expression: 'warm' },
      { type: 'reply_delta', text: 'I hear ' },
      { type: 'reply_delta', text: 'you.' },
      { type: 'expression', id: 'concerned' },
      { type: 'reply_end', turnId: 't1' },
    ],
    { ...initialState, phase: 'connecting' },
  );
  expect(s.messages).toEqual([{ id: 't1', role: 'assistant', text: 'I hear you.' }]);
  expect(s.phase).toBe('ready');
  expect(s.expression).toBe('listening');
});

test('safety only rises, countdown clears on alert and on not now', () => {
  const ends = '2026-12-09T10:00:00Z';
  let s = apply([
    { type: 'safety', level: 2, resources: true, responderOffered: true, countdownEndsAt: ends },
  ]);
  expect(s.safety).toMatchObject({ level: 2, responderOffered: true, countdownEndsAt: ends });
  s = apply([{ type: 'safety', level: 1, resources: true, responderOffered: false }], s);
  expect(s.safety.level).toBe(2);
  expect(reduce(s, { type: 'not_now' }).safety).toMatchObject({
    countdownEndsAt: null,
    stopped: true,
  });
  s = apply(
    [{ type: 'safety', level: 3, resources: true, responderOffered: true, contactsAlerted: true }],
    s,
  );
  expect(s.safety).toMatchObject({ contactsAlerted: true, countdownEndsAt: null });
});

test('countdown is told in words', () => {
  expect(wordsLeft(110_000)).toBe('couple');
  expect(wordsLeft(60_000)).toBe('aboutMinute');
  expect(wordsLeft(20_000)).toBe('underMinute');
  expect(wordsLeft(3_000)).toBe('moments');
});

class FakeSocket {
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: ((e: { code: number }) => void) | null = null;
  send = (d: string) => void this.sent.push(d);
  close = vi.fn();
}

const sentFrame = (ws: { sent: string[] }, i: number) =>
  JSON.parse(ws.sent[i]!) as Record<string, string>;

test('auth goes first, then the queued start and text', async () => {
  const ws = new FakeSocket();
  const live = openLive({
    url: 'ws://x',
    token: () => Promise.resolve('tok'),
    onFrame: vi.fn(),
    onClose: vi.fn(),
    socketFactory: () => ws as unknown as WebSocket,
  });
  live.start('c1', { notebook: { notes: [] }, followUps: [], history: [] });
  live.sendText('t1', 'hi');
  ws.onopen?.();
  await vi.waitFor(() => expect(ws.sent).toHaveLength(3));
  expect(ws.sent.map((s) => (JSON.parse(s) as { type: string }).type)).toEqual([
    'auth',
    'start',
    'user_text',
  ]);
  expect(sentFrame(ws, 0).token).toBe('tok');
  expect(sentFrame(ws, 1).mode).toBe('text');
});

test('close codes reach the caller', () => {
  const ws = new FakeSocket();
  const onClose = vi.fn();
  openLive({
    url: 'ws://x',
    token: () => Promise.resolve('t'),
    onFrame: vi.fn(),
    onClose,
    socketFactory: () => ws as unknown as WebSocket,
  });
  ws.onclose?.({ code: 4409 });
  expect(onClose).toHaveBeenCalledWith(4409);
});

test('the start frame drops monthly, weekly, then oldest history to fit', () => {
  const big = 'x'.repeat(10_000);
  const context = {
    notebook: { notes: [] },
    diary: { daily: ['d'], weekly: ['w1', big], monthly: [big, big, big] },
    followUps: [],
    history: [
      { role: 'user' as const, text: 'old' },
      { role: 'assistant' as const, text: big },
    ],
  };
  expect(clampStart(context as never, 25_000).diary?.monthly.length).toBeLessThan(3);
  expect(clampStart(context as never, 1_000_000)).toEqual(context);
  const tight = clampStart(context, 200);
  expect(tight.diary?.monthly).toEqual([]);
  expect(tight.diary?.weekly).toEqual([]);
  expect(tight.diary?.daily).toEqual(['d']);
  expect(tight.history).toEqual([]);
  expect(context.diary.monthly).toHaveLength(3);
});

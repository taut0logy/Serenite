import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createRealtimeClient } from '../src/features/notifications/realtime-client';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

class FakeSocket {
  sent: string[] = [];
  closed = false;
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: ((e: { code: number; reason: string }) => void) | null = null;
  send = (data: string) => void this.sent.push(data);
  close = () => void (this.closed = true);
  receive = (frame: object) => this.onmessage?.({ data: JSON.stringify(frame) });
  drop = (code: number, reason = '') => this.onclose?.({ code, reason });
}

function setup() {
  const sockets: FakeSocket[] = [];
  let n = 0;
  const onReady = vi.fn();
  const onNotification = vi.fn();
  const client = createRealtimeClient({
    url: 'ws://x/v1/rt',
    token: () => Promise.resolve(`t${++n}`),
    onReady,
    onNotification,
    events: new EventTarget(),
    socketFactory: () => {
      const s = new FakeSocket();
      sockets.push(s);
      return s as unknown as WebSocket;
    },
  });
  return { client, sockets, onReady, onNotification };
}

const tokenOf = (s: FakeSocket, i: number) => (JSON.parse(s.sent[i]!) as { token: string }).token;

test('realtime client: auth first, reauth sends a new token, backoff 1 2 4 8 30, no reconnect after 4409', async () => {
  const { client, sockets, onReady, onNotification } = setup();
  client.start();
  sockets[0]!.onopen?.();
  await vi.advanceTimersByTimeAsync(0);
  expect(tokenOf(sockets[0]!, 0)).toBe('t1');

  sockets[0]!.receive({ type: 'ready', expiresAt: new Date().toISOString() });
  expect(onReady).toHaveBeenCalledTimes(1);
  sockets[0]!.receive({ type: 'reauth' });
  await vi.advanceTimersByTimeAsync(0);
  expect(tokenOf(sockets[0]!, 1)).toBe('t2');
  const frame = {
    type: 'notification',
    id: 'n1',
    kind: 'support_reply',
    createdAt: new Date().toISOString(),
  };
  sockets[0]!.receive(frame);
  expect(onNotification).toHaveBeenCalledWith(frame);

  let last = sockets[0]!;
  for (const [i, wait] of [1000, 2000, 4000, 8000, 30_000, 30_000].entries()) {
    last.drop(1006);
    await vi.advanceTimersByTimeAsync(wait - 1);
    expect(sockets).toHaveLength(i + 1);
    await vi.advanceTimersByTimeAsync(1);
    expect(sockets).toHaveLength(i + 2);
    last = sockets[i + 1]!;
  }

  last.drop(4409, 'replaced');
  await vi.advanceTimersByTimeAsync(60_000);
  expect(sockets).toHaveLength(7);
});

test('realtime client: a second 4401 in a row stops, offline reconnects, online retries at once', async () => {
  const events = new EventTarget();
  const sockets: FakeSocket[] = [];
  const client = createRealtimeClient({
    url: 'ws://x',
    token: () => Promise.resolve('t'),
    onReady: () => undefined,
    onNotification: () => undefined,
    events,
    socketFactory: () => {
      const s = new FakeSocket();
      sockets.push(s);
      return s as unknown as WebSocket;
    },
  });
  client.start();
  sockets[0]!.drop(4401, 'token_expired');
  await vi.advanceTimersByTimeAsync(1000);
  expect(sockets).toHaveLength(2);
  sockets[1]!.drop(4401, 'token_expired');
  await vi.advanceTimersByTimeAsync(60_000);
  expect(sockets).toHaveLength(2);

  client.start();
  expect(sockets).toHaveLength(3);
  events.dispatchEvent(new Event('offline'));
  expect(sockets[2]!.closed).toBe(true);
  events.dispatchEvent(new Event('online'));
  expect(sockets).toHaveLength(4);
});

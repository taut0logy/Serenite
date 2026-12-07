import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import {
  createSignalingClient,
  MeetError,
  REQUEST_TIMEOUT_MS,
  type SocketLike,
} from '../src/features/meeting/signaling-client';

type Fake = SocketLike & { sent: { id: number; method: string }[] };
const event = <T>(value: object) => value as T;

function fake(): Fake {
  const socket: Fake = {
    sent: [],
    onopen: null,
    onmessage: null,
    onclose: null,
    send: (data) => void socket.sent.push(JSON.parse(data) as { id: number; method: string }),
    close: () => undefined,
  };
  return socket;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('window', { setTimeout, clearTimeout });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const reply = (socket: Fake, body: object) =>
  socket.onmessage?.(event({ data: JSON.stringify(body) }));

test('signaling client: replies matched by id; timeout rejects; close code reaches onClose', async () => {
  const socket = fake();
  const client = createSignalingClient('ws://x', () => socket);
  const notices: string[] = [];
  const closes: [number, string][] = [];
  client.onNotice((n) => notices.push(n.notice));
  client.onClose((code, reason) => closes.push([code, reason]));
  socket.onopen?.(event({}));

  const first = client.request('room.sync', {});
  const second = client.request('leave', {});
  await vi.advanceTimersByTimeAsync(0);
  expect(socket.sent.map((m) => m.method)).toEqual(['room.sync', 'leave']);

  reply(socket, { id: socket.sent[1]!.id, ok: true, data: { leftOk: true } });
  reply(socket, { notice: 'speaker', data: { peerId: null } });
  reply(socket, { id: socket.sent[0]!.id, ok: false, error: { code: 'meet.not_admitted' } });
  await expect(second).resolves.toEqual({ leftOk: true });
  await expect(first).rejects.toMatchObject({ code: 'meet.not_admitted' });
  expect(notices).toEqual(['speaker']);

  const slow = client.request('admitAll', {});
  const outcome = expect(slow).rejects.toBeInstanceOf(MeetError);
  await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS + 1);
  await outcome;

  const last = client.request('end', {});
  const lost = expect(last).rejects.toMatchObject({ code: 'meet.unavailable' });
  await vi.advanceTimersByTimeAsync(0);
  socket.onclose?.(event({ code: 4410, reason: 'ended' }));
  await lost;
  expect(closes).toEqual([[4410, 'ended']]);
});

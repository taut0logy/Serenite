import type { PeerView, RoomSnapshot, ServerNotice } from '@serenite/contracts';
import { expect, test } from 'vitest';
import {
  initialMeeting,
  meetingReducer,
  type MeetingAction,
  type MeetingState,
} from '../src/features/meeting/meeting-reducer';

const peer = (id: string, extra: Partial<PeerView> = {}): PeerView => ({
  id,
  name: id,
  role: 'participant',
  mic: true,
  cam: true,
  hand: false,
  sharing: false,
  connected: true,
  ...extra,
});

const snapshot = (rev: number): RoomSnapshot => ({
  rev,
  self: peer('me'),
  peers: [peer('me')],
  producers: [],
  chat: [],
  poll: null,
  waiting: [],
  flags: { chat: true },
  hosted: true,
  endsAt: '2026-12-07T10:00:00.000Z',
  notice: null,
});

const run = (actions: MeetingAction[], from: MeetingState = initialMeeting) =>
  actions.reduce(meetingReducer, from);
const notice = (n: ServerNotice): MeetingAction => ({ type: 'notice', notice: n });

test('reducer: waiting -> admitted -> room; terminal is final; stale rev triggers sync', () => {
  const waiting = run([{ type: 'joining' }, { type: 'waiting', peerId: 'me' }]);
  expect(waiting.phase).toBe('waiting');

  const room = run(
    [
      notice({
        notice: 'admitted',
        data: { sessionPass: 'p', snapshot: snapshot(4), iceServers: [] },
      }),
    ],
    waiting,
  );
  expect(room.phase).toBe('room');
  expect(room.rev).toBe(4);

  const joined = run([notice({ notice: 'peer.joined', rev: 5, data: peer('a') })], room);
  expect(joined.peers.map((p) => p.id)).toEqual(['me', 'a']);
  expect(joined.rev).toBe(5);

  const stale = run([notice({ notice: 'peer.left', rev: 5, data: { peerId: 'a' } })], joined);
  expect(stale).toBe(joined);

  const gap = run([notice({ notice: 'peer.left', rev: 9, data: { peerId: 'a' } })], joined);
  expect(gap.needsSync).toBe(true);
  expect(gap.peers).toHaveLength(2);
  expect(run([{ type: 'snapshot', snapshot: snapshot(9) }], gap).needsSync).toBe(false);

  const ended = run([notice({ notice: 'terminal', data: { reason: 'removed' } })], joined);
  expect(ended.phase).toBe('terminal');
  expect(run([{ type: 'snapshot', snapshot: snapshot(20) }, { type: 'joining' }], ended)).toBe(
    ended,
  );
  expect(run([{ type: 'reset' }], ended).phase).toBe('lobby');
});

test('reducer: waiting list, room_full and facilitator return clear the right state', () => {
  const room = run([{ type: 'snapshot', snapshot: snapshot(1), peerId: 'me' }]);
  const listed = run(
    [notice({ notice: 'waiting.list', rev: 2, data: { waiting: [{ id: 'w', name: 'Wen' }] } })],
    room,
  );
  expect(listed.waiting).toEqual([{ id: 'w', name: 'Wen' }]);
  const cleared = run([notice({ notice: 'waiting.list', rev: 2, data: { waiting: [] } })], listed);
  expect(cleared.waiting).toEqual([]);

  const absent = run(
    [notice({ notice: 'room.notice', rev: 3, data: { kind: 'facilitator_absent', until: 'x' } })],
    listed,
  );
  expect(absent.notice?.kind).toBe('facilitator_absent');
  const back = run(
    [notice({ notice: 'peer.updated', rev: 4, data: peer('f', { role: 'facilitator' }) })],
    absent,
  );
  expect(back.notice).toBeNull();

  expect(run([{ type: 'refused', code: 'meet.room_full' }]).phase).toBe('waiting');
  expect(run([{ type: 'refused', code: 'meet.unavailable' }]).phase).toBe('lobby');
});

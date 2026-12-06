import { canModerate } from '../domain/admission.js';
import { closePoll, createPoll, pollView, vote } from '../domain/poll.js';
import type { Conn, MeetDeps } from './deps.js';
import type { LiveRoom } from './live-room.js';
import { MeetError } from './ports.js';
import { requirePeer } from './ready.js';

const moderator = (conn: Conn) => {
  const r = requirePeer(conn);
  if (!canModerate(r.room.state, r.peerId, 'poll')) throw new MeetError('meet.forbidden');
  return r.room;
};

function broadcastPoll(room: LiveRoom): void {
  room.bump();
  for (const id of room.admittedIds()) {
    const userId = room.state.peers.get(id)?.userId;
    const poll = room.poll;
    if (userId && poll) room.notify({ notice: 'poll.state', data: pollView(poll, userId) }, [id]);
  }
}

export function createPollAction(
  deps: MeetDeps,
  conn: Conn,
  data: { question: string; options: string[] },
): { pollId: string } {
  const room = moderator(conn);
  const made = createPoll(room.poll, data, deps.newId());
  if ('error' in made) throw new MeetError(made.error);
  room.poll = made;
  broadcastPoll(room);
  return { pollId: made.id };
}

export function votePoll(
  conn: Conn,
  data: { pollId: string; option: number },
): Record<string, never> {
  const { room, peer } = requirePeer(conn);
  const poll = room.poll;
  if (poll?.id !== data.pollId) throw new MeetError('meet.not_found');
  if (poll.closed || data.option >= poll.options.length) throw new MeetError('meet.validation');
  room.poll = vote(poll, peer.userId, data.option);
  return {};
}

export function closePollAction(conn: Conn, data: { pollId: string }): Record<string, never> {
  const room = moderator(conn);
  const poll = room.poll;
  if (poll?.id !== data.pollId) throw new MeetError('meet.not_found');
  if (poll.closed) return {};
  room.poll = closePoll(poll);
  broadcastPoll(room);
  return {};
}

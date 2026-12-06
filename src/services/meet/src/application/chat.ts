import type { ReactionEmoji } from '@serenite/contracts';
import { canModerate } from '../domain/admission.js';
import { appendChat } from '../domain/chat-log.js';
import { next } from '../domain/room-state.js';
import type { Conn, MeetDeps } from './deps.js';
import { MeetError } from './ports.js';
import { requirePeer } from './ready.js';

type Done = Record<string, never>;

export function sendChat(deps: MeetDeps, conn: Conn, data: { text: string }, now: Date): Done {
  const { room, peerId, peer } = requirePeer(conn);
  if (!room.state.flags.chat) throw new MeetError('meet.chat_off');
  const message = { id: deps.newId(), peerId, name: peer.name, text: data.text, at: now.getTime() };
  room.chat = appendChat(room.chat, message);
  room.notify({ notice: 'chat.message', data: { ...message, at: now.toISOString() } });
  return {};
}

export function toggleChat(conn: Conn, data: { enabled: boolean }): Done {
  const { room, peerId } = requirePeer(conn);
  if (!canModerate(room.state, peerId, 'chat')) throw new MeetError('meet.forbidden');
  if (room.state.flags.chat === data.enabled) return {};
  room.state = next(room.state, { flags: { chat: data.enabled } });
  room.notify({ notice: 'chat.state', data: { enabled: data.enabled } });
  return {};
}

export function sendReaction(conn: Conn, data: { emoji: ReactionEmoji }): Done {
  const { room, peerId } = requirePeer(conn);
  room.notify({ notice: 'reaction', data: { peerId, emoji: data.emoji } });
  return {};
}

export function setHand(conn: Conn, data: { raised: boolean }): Done {
  const { room, peerId, peer } = requirePeer(conn);
  if (peer.hand === data.raised) return {};
  room.patchPeer(peerId, { hand: data.raised });
  room.notify({ notice: 'peer.updated', data: room.selfView(peerId) });
  return {};
}

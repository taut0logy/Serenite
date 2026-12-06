import {
  next,
  participantCount,
  seatOf,
  type ModAction,
  type RoomError,
  type RoomState,
  type WaitingEntry,
} from './room-state.js';

export const canModerate = (room: RoomState, actorPeerId: string, action: ModAction): boolean => {
  const actor = room.peers.get(actorPeerId);
  if (!actor?.connected) return false;
  if (actor.role === 'facilitator') return true;
  return !room.hosted && (action === 'admit' || action === 'deny');
};

const seatWaiting = (room: RoomState, e: WaitingEntry, now: Date) => {
  const waiting = new Map(room.waiting);
  waiting.delete(e.peerId);
  const peers = new Map(room.peers).set(e.peerId, seatOf(e, 'participant', now));
  return { waiting, peers };
};

export const admit = (
  room: RoomState,
  actorPeerId: string,
  peerId: string,
  now: Date,
): { room: RoomState } | { error: RoomError } => {
  if (!canModerate(room, actorPeerId, 'admit')) return { error: 'meet.forbidden' };
  const entry = room.waiting.get(peerId);
  if (!entry) return { error: 'meet.not_found' };
  if (participantCount(room) >= room.capacity) return { error: 'meet.room_full' };
  return { room: next(room, seatWaiting(room, entry, now)) };
};

export const admitAll = (
  room: RoomState,
  actorPeerId: string,
  now: Date,
): { room: RoomState; admitted: string[]; left: number } => {
  if (!canModerate(room, actorPeerId, 'admit')) {
    return { room, admitted: [], left: room.waiting.size };
  }
  const room0 = { ...room, peers: new Map(room.peers), waiting: new Map(room.waiting) };
  const admitted: string[] = [];
  for (const e of room.waiting.values()) {
    if (participantCount(room0) >= room.capacity) break;
    room0.waiting.delete(e.peerId);
    room0.peers.set(e.peerId, seatOf(e, 'participant', now));
    admitted.push(e.peerId);
  }
  const out = admitted.length ? next(room0) : room;
  return { room: out, admitted, left: out.waiting.size };
};

export const deny = (
  room: RoomState,
  actorPeerId: string,
  peerId: string,
): { room: RoomState } | { error: RoomError } => {
  if (!canModerate(room, actorPeerId, 'deny')) return { error: 'meet.forbidden' };
  if (!room.waiting.has(peerId)) return { error: 'meet.not_found' };
  const waiting = new Map(room.waiting);
  waiting.delete(peerId);
  return { room: next(room, { waiting }) };
};

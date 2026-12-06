export type PeerRole = 'facilitator' | 'participant';
export type ModAction = 'admit' | 'deny' | 'mute' | 'remove' | 'end' | 'chat' | 'poll';
export type RoomError = 'meet.forbidden' | 'meet.not_found' | 'meet.room_full';

export const MAX_PARTICIPANTS = 12;

export interface PeerState {
  id: string;
  userId: string;
  name: string;
  role: PeerRole;
  mic: boolean;
  cam: boolean;
  hand: boolean;
  sharing: boolean;
  connected: boolean;
  admittedAt: Date;
}

export interface WaitingEntry {
  peerId: string;
  userId: string;
  name: string;
  at: Date;
}

export interface RoomState {
  occurrenceId: string;
  groupId: string;
  hosted: boolean;
  capacity: number;
  rev: number;
  peers: Map<string, PeerState>;
  waiting: Map<string, WaitingEntry>;
  flags: { chat: boolean };
  facilitatorAbsentSince: Date | null;
}

export interface Arrival {
  peerId: string;
  userId: string;
  name: string;
  role: PeerRole;
  capacity: number;
}

const cap = (n: number): number => Math.min(Math.max(n, 0), MAX_PARTICIPANTS);

export const next = (room: RoomState, patch: Partial<RoomState> = {}): RoomState => ({
  ...room,
  ...patch,
  rev: room.rev + 1,
});

export const seatOf = (
  a: { peerId: string; userId: string; name: string },
  role: PeerRole,
  now: Date,
) =>
  ({
    id: a.peerId,
    userId: a.userId,
    name: a.name,
    role,
    mic: false,
    cam: false,
    hand: false,
    sharing: false,
    connected: true,
    admittedAt: now,
  }) satisfies PeerState;

const hasFacilitator = (peers: Map<string, PeerState>): boolean =>
  [...peers.values()].some((p) => p.role === 'facilitator' && p.connected);

const absence = (room: RoomState, peers: Map<string, PeerState>, now: Date): Date | null =>
  !room.hosted || hasFacilitator(peers) ? null : (room.facilitatorAbsentSince ?? now);

export const newRoom = (a: {
  occurrenceId: string;
  groupId: string;
  hosted: boolean;
  capacity: number;
}): RoomState => ({
  occurrenceId: a.occurrenceId,
  groupId: a.groupId,
  hosted: a.hosted,
  capacity: cap(a.capacity),
  rev: 0,
  peers: new Map(),
  waiting: new Map(),
  flags: { chat: true },
  facilitatorAbsentSince: null,
});

export const participantCount = (room: RoomState): number =>
  [...room.peers.values()].filter((p) => p.role === 'participant').length;

export const arrive = (
  room: RoomState,
  arrival: Arrival,
  now: Date,
): { room: RoomState; outcome: 'admitted' | 'waiting' } | { error: 'meet.room_full' } => {
  const capacity = cap(arrival.capacity);
  const admitted = arrival.role === 'facilitator' || (!room.hosted && room.peers.size === 0);
  if (admitted) {
    const peers = new Map(room.peers).set(arrival.peerId, seatOf(arrival, arrival.role, now));
    const facilitatorAbsentSince =
      arrival.role === 'facilitator' ? null : room.facilitatorAbsentSince;
    return { room: next(room, { capacity, peers, facilitatorAbsentSince }), outcome: 'admitted' };
  }
  if (room.waiting.size >= capacity) return { error: 'meet.room_full' };
  const waiting = new Map(room.waiting).set(arrival.peerId, {
    peerId: arrival.peerId,
    userId: arrival.userId,
    name: arrival.name,
    at: now,
  });
  return { room: next(room, { capacity, waiting }), outcome: 'waiting' };
};

export const dropPeer = (room: RoomState, peerId: string, now: Date): RoomState => {
  if (room.waiting.has(peerId)) return removePeer(room, peerId, now);
  const peer = room.peers.get(peerId);
  if (!peer?.connected) return room;
  const peers = new Map(room.peers).set(peerId, { ...peer, connected: false });
  const facilitatorAbsentSince =
    peer.role === 'facilitator' ? absence(room, peers, now) : room.facilitatorAbsentSince;
  return next(room, { peers, facilitatorAbsentSince });
};

export const removePeer = (room: RoomState, peerId: string, now: Date): RoomState => {
  const peer = room.peers.get(peerId);
  if (!peer && !room.waiting.has(peerId)) return room;
  const peers = new Map(room.peers);
  const waiting = new Map(room.waiting);
  peers.delete(peerId);
  waiting.delete(peerId);
  const facilitatorAbsentSince =
    peer?.role === 'facilitator' ? absence(room, peers, now) : room.facilitatorAbsentSince;
  return next(room, { peers, waiting, facilitatorAbsentSince });
};

export const reconnect = (room: RoomState, peerId: string): RoomState => {
  const peer = room.peers.get(peerId);
  if (!peer) return room;
  const peers = new Map(room.peers).set(peerId, { ...peer, connected: true });
  const facilitatorAbsentSince = peer.role === 'facilitator' ? null : room.facilitatorAbsentSince;
  return next(room, { peers, facilitatorAbsentSince });
};

export const takeover = (room: RoomState, userId: string): string | null =>
  [...room.peers.values()].find((p) => p.userId === userId)?.id ??
  [...room.waiting.values()].find((w) => w.userId === userId)?.peerId ??
  null;

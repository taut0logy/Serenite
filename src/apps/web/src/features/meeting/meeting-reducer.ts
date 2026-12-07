import type { PeerView, RoomSnapshot, ServerNotice, TerminalReason } from '@serenite/contracts';

export type Producer = RoomSnapshot['producers'][number];
export type Consumer = {
  id: string;
  producerId: string;
  peerId: string;
  kind: 'audio' | 'video';
  source: 'mic' | 'cam' | 'screen';
  paused: boolean;
};
type RoomNotice = NonNullable<RoomSnapshot['notice']>;

export type MeetingState = {
  phase: 'lobby' | 'joining' | 'waiting' | 'room' | 'terminal';
  peerId: string | null;
  rev: number;
  needsSync: boolean;
  hosted: boolean;
  self: PeerView | null;
  peers: PeerView[];
  producers: Producer[];
  consumers: Consumer[];
  waiting: { id: string; name: string }[];
  speaker: string | null;
  endsAt: string | null;
  notice: RoomNotice | null;
  terminal: TerminalReason | null;
  error: string | null;
  reconnecting: boolean;
};

export type MeetingAction =
  | { type: 'joining' }
  | { type: 'waiting'; peerId: string }
  | { type: 'snapshot'; snapshot: RoomSnapshot; peerId?: string }
  | { type: 'notice'; notice: ServerNotice }
  | { type: 'refused'; code: string }
  | { type: 'reconnecting'; on: boolean }
  | { type: 'terminal'; reason: TerminalReason }
  | { type: 'reset' };

export const initialMeeting: MeetingState = {
  phase: 'lobby',
  peerId: null,
  rev: 0,
  needsSync: false,
  hosted: false,
  self: null,
  peers: [],
  producers: [],
  consumers: [],
  waiting: [],
  speaker: null,
  endsAt: null,
  notice: null,
  terminal: null,
  error: null,
  reconnecting: false,
};

const upsert = <T extends { id: string }>(list: T[], item: T) =>
  list.some((x) => x.id === item.id)
    ? list.map((x) => (x.id === item.id ? item : x))
    : [...list, item];

const enter = (state: MeetingState, snapshot: RoomSnapshot, peerId?: string): MeetingState => ({
  ...state,
  phase: 'room',
  peerId: peerId ?? state.peerId,
  rev: snapshot.rev,
  needsSync: false,
  hosted: snapshot.hosted,
  self: snapshot.self,
  peers: snapshot.peers,
  producers: snapshot.producers,
  consumers: peerId ? [] : state.consumers,
  waiting: snapshot.waiting,
  endsAt: snapshot.endsAt,
  notice: snapshot.notice,
  error: null,
  reconnecting: false,
});

function applyNotice(state: MeetingState, n: ServerNotice): MeetingState {
  switch (n.notice) {
    case 'waiting.list':
      return { ...state, waiting: n.data.waiting };
    case 'peer.joined':
    case 'peer.updated':
      return {
        ...state,
        peers: upsert(state.peers, n.data),
        self: n.data.id === state.self?.id ? n.data : state.self,
        notice:
          n.data.role === 'facilitator' &&
          n.data.connected &&
          state.notice?.kind === 'facilitator_absent'
            ? null
            : state.notice,
      };
    case 'peer.left':
      return {
        ...state,
        peers: state.peers.filter((p) => p.id !== n.data.peerId),
        consumers: state.consumers.filter((c) => c.peerId !== n.data.peerId),
      };
    case 'producer.new':
      return { ...state, producers: upsert(state.producers, n.data) };
    case 'producer.closed':
      return { ...state, producers: state.producers.filter((p) => p.id !== n.data.producerId) };
    case 'producer.paused':
    case 'producer.resumed':
      return {
        ...state,
        producers: state.producers.map((p) =>
          p.id === n.data.producerId ? { ...p, paused: n.notice === 'producer.paused' } : p,
        ),
      };
    case 'consumer.new':
      return {
        ...state,
        consumers: upsert(state.consumers, {
          id: n.data.id,
          producerId: n.data.producerId,
          peerId: n.data.peerId,
          kind: n.data.kind,
          source: n.data.source,
          paused: n.data.paused,
        }),
      };
    case 'consumer.closed':
      return { ...state, consumers: state.consumers.filter((c) => c.id !== n.data.consumerId) };
    case 'consumer.paused':
    case 'consumer.resumed':
      return {
        ...state,
        consumers: state.consumers.map((c) =>
          c.id === n.data.consumerId ? { ...c, paused: n.notice === 'consumer.paused' } : c,
        ),
      };
    case 'speaker':
      return { ...state, speaker: n.data.peerId };
    case 'room.notice':
      return { ...state, notice: n.data };
    default:
      return state;
  }
}

function reduceNotice(state: MeetingState, n: ServerNotice): MeetingState {
  if (n.notice === 'terminal') return { ...state, phase: 'terminal', terminal: n.data.reason };
  if (n.notice === 'admitted') return enter(state, n.data.snapshot);
  if (state.phase !== 'room' && state.phase !== 'waiting') return state;
  if (n.rev === undefined) return applyNotice(state, n);
  if (n.notice === 'waiting.list' && n.rev === state.rev) return applyNotice(state, n);
  if (n.rev <= state.rev) return state;
  if (n.rev !== state.rev + 1) return { ...state, needsSync: true };
  return { ...applyNotice(state, n), rev: n.rev };
}

export function meetingReducer(state: MeetingState, action: MeetingAction): MeetingState {
  if (action.type === 'reset') return initialMeeting;
  if (state.phase === 'terminal') return state;
  switch (action.type) {
    case 'joining':
      return { ...initialMeeting, phase: 'joining' };
    case 'waiting':
      return { ...state, phase: 'waiting', peerId: action.peerId, error: null };
    case 'snapshot':
      return enter(state, action.snapshot, action.peerId);
    case 'notice':
      return reduceNotice(state, action.notice);
    case 'refused':
      return {
        ...state,
        phase: action.code === 'meet.room_full' ? 'waiting' : 'lobby',
        error: action.code,
      };
    case 'reconnecting':
      return { ...state, reconnecting: action.on };
    case 'terminal':
      return { ...state, phase: 'terminal', terminal: action.reason };
  }
}

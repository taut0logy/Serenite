import type {
  ChatMessage,
  PeerView,
  PollView,
  ReactionEmoji,
  RoomSnapshot,
  ServerNotice,
  TerminalReason,
} from '@serenite/contracts';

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
export type Reaction = { seq: number; peerId: string; emoji: ReactionEmoji };
const CHAT_KEEP = 200;
const REACTIONS_KEEP = 20;

export type TerminalView = TerminalReason | 'session_invalid';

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
  terminal: TerminalView | null;
  error: string | null;
  reconnecting: boolean;
  chat: ChatMessage[];
  chatCount: number;
  chatOn: boolean;
  poll: PollView | null;
  handOrder: string[];
  reactions: Reaction[];
  muted: { seq: number; kind: 'mic' | 'cam' } | null;
  asked: number;
};

export type MeetingAction =
  | { type: 'joining' }
  | { type: 'waiting'; peerId: string }
  | { type: 'snapshot'; snapshot: RoomSnapshot; peerId?: string }
  | { type: 'notice'; notice: ServerNotice }
  | { type: 'refused'; code: string }
  | { type: 'reconnecting'; on: boolean }
  | { type: 'voted'; option: number }
  | { type: 'terminal'; reason: TerminalView }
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
  chat: [],
  chatCount: 0,
  chatOn: true,
  poll: null,
  handOrder: [],
  reactions: [],
  muted: null,
  asked: 0,
};

const upsert = <T extends { id: string }>(list: T[], item: T) =>
  list.some((x) => x.id === item.id)
    ? list.map((x) => (x.id === item.id ? item : x))
    : [...list, item];

const raised = (peers: PeerView[], order: string[]) => {
  const now = peers.filter((p) => p.hand).map((p) => p.id);
  return [...order.filter((id) => now.includes(id)), ...now.filter((id) => !order.includes(id))];
};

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
  chat: snapshot.chat,
  chatCount: snapshot.chat.length,
  chatOn: snapshot.flags.chat,
  poll: snapshot.poll,
  handOrder: raised(snapshot.peers, state.handOrder),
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
        handOrder: raised(upsert(state.peers, n.data), state.handOrder),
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
        handOrder: state.handOrder.filter((id) => id !== n.data.peerId),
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
    case 'chat.message':
      return {
        ...state,
        chat: [...state.chat, n.data].slice(-CHAT_KEEP),
        chatCount: state.chatCount + 1,
      };
    case 'chat.state':
      return { ...state, chatOn: n.data.enabled };
    case 'poll.state':
      return { ...state, poll: n.data };
    case 'reaction': {
      const seq = (state.reactions.at(-1)?.seq ?? 0) + 1;
      return {
        ...state,
        reactions: [...state.reactions, { seq, ...n.data }].slice(-REACTIONS_KEEP),
      };
    }
    case 'muted':
      return { ...state, muted: { seq: (state.muted?.seq ?? 0) + 1, kind: n.data.kind } };
    case 'unmute.asked':
      return { ...state, asked: state.asked + 1 };
    default:
      return state;
  }
}

function reduceNotice(state: MeetingState, n: ServerNotice): MeetingState {
  if (n.notice === 'terminal') return { ...state, phase: 'terminal', terminal: n.data.reason };
  if (n.notice === 'admitted') return enter(state, n.data.snapshot);
  if (state.phase !== 'room' && state.phase !== 'waiting') return state;
  if (n.rev === undefined) return applyNotice(state, n);
  if (n.rev === state.rev) return applyNotice(state, n);
  if (n.rev < state.rev) return state;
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
    case 'voted':
      return state.poll && !state.poll.closed
        ? { ...state, poll: { ...state.poll, mine: action.option } }
        : state;
    case 'terminal':
      return { ...state, phase: 'terminal', terminal: action.reason };
  }
}

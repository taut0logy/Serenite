import { z } from 'zod';

export const MEET_LIMITS = {
  frameBytes: 65536,
  chatMax: 1000,
  chatHistory: 200,
  pollQuestionMax: 200,
  pollOptionMax: 80,
  pollOptions: [2, 5],
  helloTimeoutMs: 5000,
} as const;

export const MEET_CLOSE = {
  protocol: 4400,
  unauthorized: 4401,
  policy: 4403,
  conflict: 4409,
  gone: 4410,
  rateLimited: 4429,
  unavailable: 4503,
  mediaFailed: 1011,
} as const;

export const MeetErrorCode = z.enum([
  'meet.validation',
  'meet.token_invalid',
  'meet.token_expired',
  'meet.token_used',
  'meet.session_invalid',
  'meet.already_in_meeting',
  'meet.meeting_ended',
  'meet.room_full',
  'meet.not_admitted',
  'meet.forbidden',
  'meet.not_found',
  'meet.rate_limited',
  'meet.duplicate_source',
  'meet.screen_share_busy',
  'meet.chat_off',
  'meet.poll_open',
  'meet.unavailable',
]);
export type MeetErrorCode = z.infer<typeof MeetErrorCode>;

export const TerminalReason = z.enum([
  'denied',
  'removed',
  'paused',
  'membership_ended',
  'account_deleted',
  'replaced',
  'ended',
  'time_up',
  'facilitator_absent',
  'media_failed',
]);
export type TerminalReason = z.infer<typeof TerminalReason>;

const id = z.string().min(1);
const sfu = z.record(z.string(), z.unknown());
const kind = z.enum(['audio', 'video']);
const source = z.enum(['mic', 'cam', 'screen']);
const role = z.enum(['facilitator', 'participant']);
const empty = z.strictObject({});
const name = z.string().max(40);
const rev = z.number().int().nonnegative();
export const ReactionEmoji = z.enum(['heart', 'clap', 'thumbsup', 'smile', 'wave']);
export type ReactionEmoji = z.infer<typeof ReactionEmoji>;
const transportId = z.strictObject({ transportId: id });
const producerId = z.strictObject({ producerId: id });
const peerId = z.strictObject({ peerId: id });
const pollId = z.strictObject({ pollId: id });

const request = <M extends string, D extends z.ZodType>(method: M, data: D) =>
  z.strictObject({ id: z.number().int().nonnegative(), method: z.literal(method), data });

const hello = z.union([
  z.strictObject({ joinToken: z.string().min(1) }),
  z.strictObject({ sessionPass: z.string().min(1) }),
]);

export const ClientRequest = z.discriminatedUnion('method', [
  request('hello', hello),
  request('ready', z.strictObject({ rtpCapabilities: sfu })),
  request('transport.create', z.strictObject({ direction: z.enum(['send', 'recv']) })),
  request('transport.connect', z.strictObject({ transportId: id, dtlsParameters: sfu })),
  request('transport.restartIce', transportId),
  request('produce', z.strictObject({ transportId: id, kind, rtpParameters: sfu, source })),
  request('producer.pause', producerId),
  request('producer.resume', producerId),
  request('producer.close', producerId),
  request('consumer.resume', z.strictObject({ consumerId: id })),
  request(
    'viewport',
    z.strictObject({
      visible: z
        .array(z.strictObject({ producerId: id, width: z.number().int().min(1).max(8000) }))
        .max(16),
      pinned: z.array(id).max(4),
    }),
  ),
  request('room.sync', empty),
  request('chat.send', z.strictObject({ text: z.string().trim().min(1).max(MEET_LIMITS.chatMax) })),
  request('reaction.send', z.strictObject({ emoji: ReactionEmoji })),
  request('hand.set', z.strictObject({ raised: z.boolean() })),
  request(
    'poll.create',
    z.strictObject({
      question: z.string().trim().min(1).max(MEET_LIMITS.pollQuestionMax),
      options: z
        .array(z.string().trim().min(1).max(MEET_LIMITS.pollOptionMax))
        .min(MEET_LIMITS.pollOptions[0])
        .max(MEET_LIMITS.pollOptions[1]),
    }),
  ),
  request('poll.vote', z.strictObject({ pollId: id, option: z.number().int().nonnegative() })),
  request('poll.close', pollId),
  request('admit', peerId),
  request('deny', peerId),
  request('admitAll', empty),
  request('mute', z.strictObject({ peerId: id, kind: z.enum(['mic', 'cam']) })),
  request('askUnmute', peerId),
  request('remove', peerId),
  request('chat.toggle', z.strictObject({ enabled: z.boolean() })),
  request('end', empty),
  request('leave', empty),
]);
export type ClientRequest = z.infer<typeof ClientRequest>;

export const PeerView = z.strictObject({
  id,
  name,
  role,
  mic: z.boolean(),
  cam: z.boolean(),
  hand: z.boolean(),
  sharing: z.boolean(),
  connected: z.boolean(),
});
export type PeerView = z.infer<typeof PeerView>;

const ProducerView = z.strictObject({
  id,
  peerId: id,
  kind,
  source,
  paused: z.boolean(),
});

const ChatMessage = z.strictObject({
  id,
  peerId: id,
  name,
  text: z.string().max(MEET_LIMITS.chatMax),
  at: z.iso.datetime(),
});
export type ChatMessage = z.infer<typeof ChatMessage>;

const PollView = z.strictObject({
  id,
  question: z.string().max(MEET_LIMITS.pollQuestionMax),
  options: z
    .array(z.string().max(MEET_LIMITS.pollOptionMax))
    .min(MEET_LIMITS.pollOptions[0])
    .max(MEET_LIMITS.pollOptions[1]),
  closed: z.boolean(),
  mine: z.number().int().nonnegative().nullable(),
  counts: z.array(z.number().int().nonnegative()).nullable(),
});
export type PollView = z.infer<typeof PollView>;

const WaitingView = z.strictObject({ id, name });

const RoomNotice = z.strictObject({
  kind: z.enum(['time_warning', 'facilitator_absent']),
  until: z.iso.datetime(),
});

export const RoomSnapshot = z.strictObject({
  rev,
  self: PeerView,
  peers: z.array(PeerView),
  producers: z.array(ProducerView),
  chat: z.array(ChatMessage).max(MEET_LIMITS.chatHistory),
  poll: PollView.nullable(),
  waiting: z.array(WaitingView),
  flags: z.strictObject({ chat: z.boolean() }),
  hosted: z.boolean(),
  endsAt: z.iso.datetime(),
  notice: RoomNotice.nullable(),
});
export type RoomSnapshot = z.infer<typeof RoomSnapshot>;

export const HelloReply = z.strictObject({
  state: z.enum(['waiting', 'admitted']),
  peerId: id,
  routerRtpCapabilities: sfu,
  iceServers: z.array(sfu),
  sessionPass: z.string().min(1).optional(),
  snapshot: RoomSnapshot.optional(),
});
export type HelloReply = z.infer<typeof HelloReply>;

export const ServerReply = z.union([
  z.strictObject({ id: z.number().int().nonnegative(), ok: z.literal(true), data: z.unknown() }),
  z.strictObject({
    id: z.number().int().nonnegative(),
    ok: z.literal(false),
    error: z.strictObject({ code: MeetErrorCode }),
  }),
]);
export type ServerReply = z.infer<typeof ServerReply>;

const notice = <N extends string, D extends z.ZodType>(n: N, data: D) =>
  z.strictObject({ notice: z.literal(n), rev: rev.optional(), data });
const stateNotice = <N extends string, D extends z.ZodType>(n: N, data: D) =>
  z.strictObject({ notice: z.literal(n), rev, data });

export const ServerNotice = z.discriminatedUnion('notice', [
  stateNotice('waiting.list', z.strictObject({ waiting: z.array(WaitingView) })),
  notice(
    'admitted',
    z.strictObject({
      sessionPass: z.string().min(1),
      snapshot: RoomSnapshot,
      iceServers: z.array(sfu),
    }),
  ),
  stateNotice('peer.joined', PeerView),
  stateNotice('peer.left', peerId),
  stateNotice('peer.updated', PeerView),
  stateNotice('producer.new', ProducerView),
  stateNotice('producer.closed', producerId),
  stateNotice('producer.paused', producerId),
  stateNotice('producer.resumed', producerId),
  notice(
    'consumer.new',
    z.strictObject({
      id,
      producerId: id,
      peerId: id,
      kind,
      source,
      rtpParameters: sfu,
      paused: z.boolean(),
    }),
  ),
  notice('consumer.closed', z.strictObject({ consumerId: id })),
  notice('consumer.paused', z.strictObject({ consumerId: id })),
  notice('consumer.resumed', z.strictObject({ consumerId: id })),
  notice('chat.message', ChatMessage),
  stateNotice('chat.state', z.strictObject({ enabled: z.boolean() })),
  notice('reaction', z.strictObject({ peerId: id, emoji: ReactionEmoji })),
  stateNotice('poll.state', PollView.nullable()),
  notice('speaker', z.strictObject({ peerId: id.nullable() })),
  stateNotice('room.notice', RoomNotice),
  notice('muted', z.strictObject({ kind: z.enum(['mic', 'cam']) })),
  notice('unmute.asked', empty),
  notice('terminal', z.strictObject({ reason: TerminalReason })),
]);
export type ServerNotice = z.infer<typeof ServerNotice>;

const none = z.strictObject({});

export const ReplyData = {
  hello: HelloReply,
  ready: none,
  'transport.create': z.strictObject({
    transportId: id,
    iceParameters: sfu,
    iceCandidates: z.array(sfu),
    dtlsParameters: sfu,
  }),
  'transport.connect': none,
  'transport.restartIce': z.strictObject({ iceParameters: sfu }),
  produce: z.strictObject({ producerId: id }),
  'producer.pause': none,
  'producer.resume': none,
  'producer.close': none,
  'consumer.resume': none,
  viewport: none,
  'room.sync': RoomSnapshot,
  'chat.send': none,
  'reaction.send': none,
  'hand.set': none,
  'poll.create': z.strictObject({ pollId: id }),
  'poll.vote': none,
  'poll.close': none,
  admit: none,
  deny: none,
  admitAll: none,
  mute: none,
  askUnmute: none,
  remove: none,
  'chat.toggle': none,
  end: none,
  leave: none,
} satisfies Record<ClientRequest['method'], z.ZodType>;
export type ReplyData = { [M in keyof typeof ReplyData]: z.infer<(typeof ReplyData)[M]> };

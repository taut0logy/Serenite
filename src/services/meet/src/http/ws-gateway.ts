import websocket from '@fastify/websocket';
import { ClientRequest, MEET_CLOSE, MEET_LIMITS, type MeetErrorCode } from '@serenite/contracts';
import type { ZodApp } from '@serenite/service-kit';
import { admit, admitAll, deny } from '../application/admit.js';
import { sendChat, sendReaction, setHand, toggleChat } from '../application/chat.js';
import { connect } from '../application/connect.js';
import { resumeConsumer } from '../application/consume.js';
import type { Conn, MeetDeps } from '../application/deps.js';
import { disconnect, leave } from '../application/depart.js';
import { endMeeting } from '../application/end-meeting.js';
import { askUnmute, mute, remove } from '../application/moderate.js';
import { closePollAction, createPollAction, votePoll } from '../application/poll-actions.js';
import { MeetError } from '../application/ports.js';
import { closeProducer, produce, setProducerPaused } from '../application/produce.js';
import { ready, requireRef } from '../application/ready.js';
import { setViewport } from '../application/set-viewport.js';
import { sync } from '../application/sync.js';
import { connectTransport, createTransport, restartIce } from '../application/transport.js';
import { createLimiter, MEET_BUCKETS, type Bucket } from '../domain/rate-limiter.js';

interface Socket {
  readonly readyState: number;
  readonly OPEN: number;
  readonly bufferedAmount: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  terminate(): void;
  ping(): void;
  on(event: 'message', cb: (data: Buffer, isBinary: boolean) => void): void;
  on(event: 'pong' | 'error', cb: () => void): void;
  on(event: 'close', cb: (code: number) => void): void;
}

export interface GatewayOptions {
  helloTimeoutMs?: number;
  authDeadlineMs?: number;
  maxPreAuth?: number;
  pingMs?: number;
  silentMs?: number;
}

const CLOSE_FOR: Partial<Record<MeetErrorCode, number>> = {
  'meet.token_invalid': MEET_CLOSE.unauthorized,
  'meet.token_expired': MEET_CLOSE.unauthorized,
  'meet.session_invalid': MEET_CLOSE.unauthorized,
  'meet.unavailable': MEET_CLOSE.unavailable,
  'meet.token_used': MEET_CLOSE.conflict,
  'meet.already_in_meeting': MEET_CLOSE.conflict,
  'meet.meeting_ended': MEET_CLOSE.gone,
  'meet.room_full': MEET_CLOSE.policy,
  'meet.forbidden': MEET_CLOSE.policy,
  'meet.not_admitted': MEET_CLOSE.policy,
};

const BUCKET: Partial<Record<ClientRequest['method'], Bucket>> = {
  'chat.send': 'chat',
  'reaction.send': 'reaction',
  'hand.set': 'hand',
  produce: 'produce',
  viewport: 'viewport',
  'poll.create': 'poll',
  'poll.vote': 'poll',
  'poll.close': 'poll',
  admit: 'moderate',
  deny: 'moderate',
  admitAll: 'moderate',
  mute: 'moderate',
  askUnmute: 'moderate',
  remove: 'moderate',
  'chat.toggle': 'moderate',
  end: 'moderate',
};

const WAITING_MAY = new Set<ClientRequest['method']>(['ready', 'leave', 'room.sync']);
const AUTH_DEADLINE_MS = 10_000;
const MAX_PRE_AUTH = 200;
const MAX_BUFFERED = 1 << 20;

type Handler = (deps: MeetDeps, conn: Conn, data: never, now: Date) => unknown;
const handlers: Partial<Record<ClientRequest['method'], Handler>> = {
  ready: (_d, c, data: Parameters<typeof ready>[1]) => ready(c, data),
  'transport.create': (_d, c, data: Parameters<typeof createTransport>[1]) =>
    createTransport(c, data),
  'transport.connect': (_d, c, data: Parameters<typeof connectTransport>[1]) =>
    connectTransport(c, data),
  'transport.restartIce': (_d, c, data: Parameters<typeof restartIce>[1]) => restartIce(c, data),
  produce: (_d, c, data: Parameters<typeof produce>[1]) => produce(c, data),
  'producer.pause': (_d, c, data: { producerId: string }) => setProducerPaused(c, data, true),
  'producer.resume': (_d, c, data: { producerId: string }) => setProducerPaused(c, data, false),
  'producer.close': (_d, c, data: { producerId: string }) => closeProducer(c, data),
  'consumer.resume': (_d, c, data: { consumerId: string }) => resumeConsumer(c, data),
  viewport: (_d, c, data: Parameters<typeof setViewport>[1]) => setViewport(c, data),
  'room.sync': (_d, c) => sync(c),
  admit: (d, c, data: { peerId: string }, now) => admit(d, c, data, now),
  deny: (_d, c, data: { peerId: string }) => deny(c, data),
  admitAll: (d, c, _data, now) => admitAll(d, c, now),
  leave: (d, c, _data, now) => leave(d, c, now),
  'chat.send': (d, c, data: { text: string }, now) => sendChat(d, c, data, now),
  'chat.toggle': (_d, c, data: { enabled: boolean }) => toggleChat(c, data),
  'reaction.send': (_d, c, data: Parameters<typeof sendReaction>[1]) => sendReaction(c, data),
  'hand.set': (_d, c, data: { raised: boolean }) => setHand(c, data),
  'poll.create': (d, c, data: Parameters<typeof createPollAction>[2]) =>
    createPollAction(d, c, data),
  'poll.vote': (_d, c, data: Parameters<typeof votePoll>[1]) => votePoll(c, data),
  'poll.close': (_d, c, data: { pollId: string }) => closePollAction(c, data),
  mute: (_d, c, data: Parameters<typeof mute>[1]) => mute(c, data),
  askUnmute: (_d, c, data: { peerId: string }) => askUnmute(c, data),
  remove: (d, c, data: { peerId: string }, now) => remove(d, c, data, now),
  end: (d, c, _data, now) => endMeeting(d, c, now),
};

const idOf = (raw: unknown): number => {
  const id = (raw as { id?: unknown } | null)?.id;
  return typeof id === 'number' && Number.isInteger(id) && id >= 0 ? id : 0;
};

export async function registerSignaling(
  app: ZodApp,
  deps: MeetDeps,
  opts: GatewayOptions = {},
): Promise<void> {
  const pre = { n: 0 };
  await app.register(websocket, { options: { maxPayload: MEET_LIMITS.frameBytes } });
  app.get('/v1/meet/ws', { websocket: true }, (socket, req) => {
    // @types/ws is not installed, so the socket arrives untyped.
    // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
    handleSocket(socket, deps, opts, pre, (fields, msg) => req.log.info(fields, msg));
  });
}

function handleSocket(
  socket: Socket,
  deps: MeetDeps,
  opts: GatewayOptions,
  pre: { n: number },
  log: (fields: Record<string, unknown>, msg: string) => void,
): void {
  const limiter = createLimiter(MEET_BUCKETS);
  const conn: Conn = {
    ref: null,
    channel: {
      isOpen: () => socket.readyState === socket.OPEN,
      send(message) {
        if (socket.readyState !== socket.OPEN) return;
        if (socket.bufferedAmount > MAX_BUFFERED) return socket.terminate();
        socket.send(JSON.stringify(message));
      },
      close: (code, reason) => socket.close(code, reason),
    },
  };
  let seenAt = Date.now();
  let helloSeen = false;
  let over = 0;
  let queue: Promise<void> = Promise.resolve();

  const reject = (id: number, code: MeetErrorCode) =>
    conn.channel.send({ id, ok: false, error: { code } });
  const closeWith = (code: number, reason: string) => {
    if (socket.readyState === socket.OPEN) socket.close(code, reason);
  };

  if (pre.n >= (opts.maxPreAuth ?? MAX_PRE_AUTH)) return socket.terminate();
  pre.n++;
  let counted = true;
  const authed = () => {
    if (counted) pre.n--;
    counted = false;
    clearTimeout(authTimer);
  };
  const authTimer = setTimeout(() => socket.terminate(), opts.authDeadlineMs ?? AUTH_DEADLINE_MS);
  authTimer.unref();
  const helloTimer = setTimeout(() => {
    if (!helloSeen) socket.terminate();
  }, opts.helloTimeoutMs ?? MEET_LIMITS.helloTimeoutMs);
  const pingTimer = setInterval(() => {
    if (Date.now() - seenAt > (opts.silentMs ?? 45_000)) return socket.terminate();
    socket.ping();
  }, opts.pingMs ?? 15_000);

  const run = async (req: ClientRequest): Promise<void> => {
    const now = deps.clock();
    try {
      if (req.method === 'hello') {
        if (helloSeen) throw new MeetError('meet.validation');
        helloSeen = true;
        clearTimeout(helloTimer);
        const data = await connect(deps, conn, req.data, now);
        authed();
        conn.channel.send({ id: req.id, ok: true, data });
        if (socket.readyState !== socket.OPEN) await disconnect(deps, conn, deps.clock());
        return;
      }
      const ref = requireRef(conn);
      if (ref.room.state.waiting.has(ref.peerId) && !WAITING_MAY.has(req.method)) {
        throw new MeetError('meet.not_admitted');
      }
      const handler = handlers[req.method];
      if (!handler) throw new MeetError('meet.unavailable');
      const data = await handler(deps, conn, req.data as never, now);
      conn.channel.send({ id: req.id, ok: true, data });
      if (req.method === 'leave') closeWith(1000, 'ended');
    } catch (err) {
      const code = err instanceof MeetError ? err.code : 'meet.unavailable';
      log(
        {
          method: req.method,
          code,
          ...(err instanceof MeetError ? {} : { cause: (err as Error).name }),
        },
        'signaling request failed',
      );
      reject(req.id, code);
      if (req.method === 'hello') {
        authed();
        closeWith(CLOSE_FOR[code] ?? MEET_CLOSE.protocol, code);
      }
    }
  };

  socket.on('pong', () => void (seenAt = Date.now()));
  socket.on('message', (data, isBinary) => {
    seenAt = Date.now();
    if (!limiter.allow('frame', Date.now())) {
      reject(0, 'meet.rate_limited');
      if (++over >= 3) closeWith(MEET_CLOSE.rateLimited, 'meet.rate_limited');
      return;
    }
    if (isBinary) return closeWith(MEET_CLOSE.protocol, 'meet.validation');
    let raw: unknown;
    try {
      raw = JSON.parse(data.toString('utf8'));
    } catch {
      raw = null;
    }
    const parsed = ClientRequest.safeParse(raw);
    if (!parsed.success) {
      reject(idOf(raw), 'meet.validation');
      if (++over >= 3) closeWith(MEET_CLOSE.rateLimited, 'meet.rate_limited');
      return;
    }
    const req = parsed.data;
    const bucket = BUCKET[req.method];
    const t = Date.now();
    if (bucket && !limiter.allow(bucket, t)) {
      reject(req.id, 'meet.rate_limited');
      if (++over >= 3) closeWith(MEET_CLOSE.rateLimited, 'meet.rate_limited');
      return;
    }
    over = 0;
    queue = queue.then(() => run(req));
  });
  socket.on('close', (code: number) => {
    authed();
    clearTimeout(helloTimer);
    clearInterval(pingTimer);
    log({ close: code }, 'signaling socket closed');
    queue = queue.then(() => disconnect(deps, conn, deps.clock())).catch(() => undefined);
  });
  socket.on('error', () => socket.terminate());
}

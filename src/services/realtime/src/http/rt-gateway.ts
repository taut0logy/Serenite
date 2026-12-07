import websocket from '@fastify/websocket';
import {
  RT_CLOSE,
  RT_LIMITS,
  RT_PATH,
  RtClientFrame,
  type RtCloseReason,
} from '@serenite/contracts';
import type { ZodApp } from '@serenite/service-kit';
import type { ConnectionRegistry } from '../application/connection-registry.js';
import { authenticate } from '../application/authenticate.js';
import type { RtChannel, VerifiedToken } from '../application/ports.js';
import { reauthAt } from '../domain/auth-window.js';
import { createFrameLimiter, overCap } from '../domain/socket-limits.js';

interface Socket {
  readonly readyState: number;
  readonly OPEN: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  terminate(): void;
  ping(): void;
  on(event: 'message', cb: (data: Buffer, isBinary: boolean) => void): void;
  on(event: 'pong' | 'error', cb: () => void): void;
  on(event: 'close', cb: (code: number) => void): void;
}

export interface RtDeps {
  verify: (token: string) => Promise<VerifiedToken>;
  registry: ConnectionRegistry;
  maxSockets: number;
  clock?: () => Date;
  limits?: Partial<{
    authTimeoutMs: number;
    pingMs: number;
    silentMs: number;
    preAuth: number;
  }>;
  log: (fields: Record<string, unknown>, msg: string) => void;
}

export async function registerRealtime(app: ZodApp, deps: RtDeps) {
  const pre = { n: 0 };
  const sockets = new Set<Socket>();
  await app.register(websocket, { options: { maxPayload: RT_LIMITS.frameBytes } });
  app.get(RT_PATH, { websocket: true }, (socket) => {
    // @types/ws is not installed, so the socket arrives untyped.
    // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
    handle(socket, deps, pre, sockets);
  });
  return { closeAll: () => sockets.forEach((s) => s.close(RT_CLOSE.goingAway, 'going_away')) };
}

function handle(socket: Socket, deps: RtDeps, pre: { n: number }, sockets: Set<Socket>): void {
  const { registry, log } = deps;
  const clock = deps.clock ?? (() => new Date());
  const limits = { ...RT_LIMITS, ...deps.limits };
  if (overCap(pre.n, limits.preAuth) || overCap(registry.size() + pre.n, deps.maxSockets)) {
    return socket.terminate();
  }
  pre.n++;
  sockets.add(socket);
  let counted = true;
  let who: { userId: string; sessionId: string } | null = null;
  let seenAt = Date.now();
  let queue: Promise<void> = Promise.resolve();
  let reauthTimer: NodeJS.Timeout | undefined;
  let expiryTimer: NodeJS.Timeout | undefined;
  const limiter = createFrameLimiter(RT_LIMITS.frames, RT_LIMITS.framesWindowMs);

  const closeWith = (code: number, reason: string) => {
    if (socket.readyState !== socket.OPEN) return;
    log({ code, reason }, 'realtime socket closing');
    socket.close(code, reason);
  };
  const channel: RtChannel = {
    send(frame) {
      if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(frame));
    },
    close: closeWith,
  };
  const uncount = () => {
    if (counted) pre.n--;
    counted = false;
  };
  const authTimer = setTimeout(() => {
    closeWith(RT_CLOSE.protocol, 'auth_timeout' satisfies RtCloseReason);
    socket.terminate();
  }, limits.authTimeoutMs);
  authTimer.unref();
  const pingTimer = setInterval(() => {
    if (Date.now() - seenAt > limits.silentMs) return socket.terminate();
    socket.ping();
  }, limits.pingMs);
  pingTimer.unref();

  const arm = (exp: Date) => {
    clearTimeout(reauthTimer);
    clearTimeout(expiryTimer);
    const now = clock();
    reauthTimer = setTimeout(
      () => channel.send({ type: 'reauth' }),
      reauthAt(exp, now).getTime() - now.getTime(),
    );
    expiryTimer = setTimeout(
      () => closeWith(RT_CLOSE.unauthorized, 'token_expired' satisfies RtCloseReason),
      Math.max(exp.getTime() - now.getTime(), 0),
    );
    reauthTimer.unref();
    expiryTimer.unref();
  };

  const onAuth = async (token: string) => {
    let result;
    try {
      result = await authenticate(deps.verify, token, who);
    } catch (err) {
      log({ err: (err as Error).name }, 'realtime verifier unavailable');
      return closeWith(RT_CLOSE.unavailable, 'unavailable' satisfies RtCloseReason);
    }
    if ('close' in result) return closeWith(RT_CLOSE.unauthorized, result.close);
    if (socket.readyState !== socket.OPEN) return;
    const { principal, exp } = result;
    if (who) registry.rebind(channel, principal.sessionId);
    else {
      const oldest = registry.add(principal.userId, principal.sessionId, channel);
      oldest?.close(RT_CLOSE.replaced, 'replaced');
      clearTimeout(authTimer);
      uncount();
    }
    who = { userId: principal.userId, sessionId: principal.sessionId };
    arm(exp);
    channel.send({ type: 'ready', expiresAt: exp.toISOString() });
  };

  socket.on('pong', () => void (seenAt = Date.now()));
  socket.on('message', (data, isBinary) => {
    seenAt = Date.now();
    if (!limiter.allow(seenAt)) return closeWith(RT_CLOSE.rateLimited, 'rate_limited');
    let raw: unknown;
    try {
      raw = isBinary ? null : JSON.parse(data.toString('utf8'));
    } catch {
      raw = null;
    }
    const frame = RtClientFrame.safeParse(raw);
    if (!frame.success) return closeWith(RT_CLOSE.protocol, 'protocol');
    queue = queue.then(() => onAuth(frame.data.token));
  });
  socket.on('close', (code: number) => {
    clearTimeout(authTimer);
    clearTimeout(reauthTimer);
    clearTimeout(expiryTimer);
    clearInterval(pingTimer);
    uncount();
    registry.remove(channel);
    sockets.delete(socket);
    log({ close: code }, 'realtime socket closed');
  });
  socket.on('error', () => socket.terminate());
}

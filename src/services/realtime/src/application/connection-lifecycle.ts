import { RT_CLOSE, RT_LIMITS, RtClientFrame, type RtCloseReason } from '@serenite/contracts';
import { reauthAt } from '../domain/auth-window.js';
import { createFrameLimiter, overCap } from '../domain/socket-limits.js';
import { authenticate } from './authenticate.js';
import type { ConnectionRegistry } from './connection-registry.js';
import type { RtChannel, RtSocket, Timers, VerifiedToken } from './ports.js';

export interface LifecycleDeps {
  verify: (token: string) => Promise<VerifiedToken>;
  registry: ConnectionRegistry;
  maxSockets: number;
  timers: Timers;
  clock: () => Date;
  now: () => number;
  limits?: Partial<{ authTimeoutMs: number; pingMs: number; silentMs: number; preAuth: number }>;
  log: (fields: Record<string, unknown>, msg: string) => void;
}

export interface Connection {
  onFrame(text: string | null): void;
  onPong(): void;
  onClosed(code: number): void;
}

export function createLifecycle(deps: LifecycleDeps) {
  const { registry, log, timers, clock, now } = deps;
  const limits = { ...RT_LIMITS, ...deps.limits };
  let pre = 0;
  const sockets = new Set<RtSocket>();

  const open = (socket: RtSocket): Connection | null => {
    if (overCap(pre, limits.preAuth) || overCap(registry.size() + pre, deps.maxSockets)) {
      socket.terminate();
      return null;
    }
    pre++;
    sockets.add(socket);
    let counted = true;
    let who: { userId: string; sessionId: string } | null = null;
    let seenAt = now();
    let queue: Promise<void> = Promise.resolve();
    let cancelReauth = () => {};
    let cancelExpiry = () => {};
    const limiter = createFrameLimiter(RT_LIMITS.frames, RT_LIMITS.framesWindowMs);

    const closeWith = (code: number, reason: string) => {
      if (!socket.isOpen()) return;
      log({ code, reason }, 'realtime socket closing');
      socket.close(code, reason);
    };
    const channel: RtChannel = {
      send(frame) {
        if (socket.isOpen()) socket.send(JSON.stringify(frame));
      },
      close: closeWith,
    };
    const uncount = () => {
      if (counted) pre--;
      counted = false;
    };
    const cancelAuth = timers.after(limits.authTimeoutMs, () => {
      closeWith(RT_CLOSE.protocol, 'auth_timeout' satisfies RtCloseReason);
      socket.terminate();
    });
    const cancelPing = timers.every(limits.pingMs, () => {
      if (now() - seenAt > limits.silentMs) return socket.terminate();
      socket.ping();
    });

    const arm = (exp: Date) => {
      cancelReauth();
      cancelExpiry();
      const at = clock();
      cancelReauth = timers.after(reauthAt(exp, at).getTime() - at.getTime(), () =>
        channel.send({ type: 'reauth' }),
      );
      cancelExpiry = timers.after(Math.max(exp.getTime() - at.getTime(), 0), () =>
        closeWith(RT_CLOSE.unauthorized, 'token_expired' satisfies RtCloseReason),
      );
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
      if (!socket.isOpen()) return;
      const { principal, exp } = result;
      if (who) registry.rebind(channel, principal.sessionId);
      else {
        const oldest = registry.add(principal.userId, principal.sessionId, channel);
        oldest?.close(RT_CLOSE.replaced, 'replaced');
        cancelAuth();
        uncount();
      }
      who = { userId: principal.userId, sessionId: principal.sessionId };
      arm(exp);
      channel.send({ type: 'ready', expiresAt: exp.toISOString() });
    };

    return {
      onPong: () => void (seenAt = now()),
      onFrame(text) {
        seenAt = now();
        if (!limiter.allow(seenAt)) return closeWith(RT_CLOSE.rateLimited, 'rate_limited');
        let raw: unknown;
        try {
          raw = text === null ? null : JSON.parse(text);
        } catch {
          raw = null;
        }
        const frame = RtClientFrame.safeParse(raw);
        if (!frame.success) return closeWith(RT_CLOSE.protocol, 'protocol');
        queue = queue.then(() => onAuth(frame.data.token));
      },
      onClosed(code) {
        cancelAuth();
        cancelReauth();
        cancelExpiry();
        cancelPing();
        uncount();
        registry.remove(channel);
        sockets.delete(socket);
        log({ close: code }, 'realtime socket closed');
      },
    };
  };

  return {
    open,
    closeAll: () => sockets.forEach((s) => s.close(RT_CLOSE.goingAway, 'going_away')),
  };
}

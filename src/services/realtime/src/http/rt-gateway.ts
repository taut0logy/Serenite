import websocket from '@fastify/websocket';
import { RT_LIMITS, RT_PATH } from '@serenite/contracts';
import type { ZodApp } from '@serenite/service-kit';
import { createLifecycle, type LifecycleDeps } from '../application/connection-lifecycle.js';
import { nodeTimers } from '../infrastructure/node-timers.js';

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

export type RtDeps = Omit<LifecycleDeps, 'timers' | 'clock' | 'now'> &
  Partial<Pick<LifecycleDeps, 'timers' | 'clock' | 'now'>>;

export async function registerRealtime(app: ZodApp, deps: RtDeps) {
  const lifecycle = createLifecycle({
    timers: nodeTimers,
    clock: () => new Date(),
    now: () => Date.now(),
    ...deps,
  });
  await app.register(websocket, { options: { maxPayload: RT_LIMITS.frameBytes } });
  app.get(RT_PATH, { websocket: true }, (raw) => {
    // @types/ws is not installed, so the socket arrives untyped.
    // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
    const socket: Socket = raw;
    const conn = lifecycle.open({
      isOpen: () => socket.readyState === socket.OPEN,
      send: (text) => socket.send(text),
      close: (code, reason) => socket.close(code, reason),
      terminate: () => socket.terminate(),
      ping: () => socket.ping(),
    });
    if (!conn) return;
    socket.on('message', (data, isBinary) => conn.onFrame(isBinary ? null : data.toString('utf8')));
    socket.on('pong', () => conn.onPong());
    socket.on('close', (code) => conn.onClosed(code));
    socket.on('error', () => socket.terminate());
  });
  return { closeAll: lifecycle.closeAll };
}

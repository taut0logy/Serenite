import type { ClientRequest, ReplyData, ServerNotice } from '@serenite/contracts';

type Method = ClientRequest['method'];
type Data<M extends Method> = Extract<ClientRequest, { method: M }>['data'];
export type Reply<M extends Method> = ReplyData[M];

export const REQUEST_TIMEOUT_MS = 10_000;

export class MeetError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

export type SocketLike = {
  send(data: string): void;
  close(code?: number, reason?: string): void;
  onopen: ((event: Event) => void) | null;
  onmessage: ((event: MessageEvent) => void) | null;
  onclose: ((event: CloseEvent) => void) | null;
};

type Pending = { resolve: (data: unknown) => void; reject: (error: Error) => void; timer: number };

export function createSignalingClient(
  url: string,
  socketFactory: (url: string) => SocketLike = (u) => new WebSocket(u),
) {
  const socket = socketFactory(url);
  const pending = new Map<number, Pending>();
  let nextId = 1;
  let closed = false;
  let noticeCb: (notice: ServerNotice) => void = () => undefined;
  let closeCb: (code: number, reason: string) => void = () => undefined;

  let abortOpen: (error: Error) => void = () => undefined;
  const opened = new Promise<void>((resolve, reject) => {
    socket.onopen = () => resolve();
    abortOpen = reject;
  });
  opened.catch(() => undefined);

  const failAll = (error: Error) => {
    abortOpen(error);
    for (const p of pending.values()) {
      window.clearTimeout(p.timer);
      p.reject(error);
    }
    pending.clear();
  };

  socket.onmessage = (event) => {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(String(event.data)) as Record<string, unknown>;
    } catch {
      return;
    }
    if (typeof msg['notice'] === 'string') {
      noticeCb(msg as unknown as ServerNotice);
      return;
    }
    const entry = typeof msg['id'] === 'number' ? pending.get(msg['id']) : undefined;
    if (!entry) return;
    pending.delete(msg['id'] as number);
    window.clearTimeout(entry.timer);
    if (msg['ok'] === true) entry.resolve(msg['data']);
    else entry.reject(new MeetError((msg['error'] as { code?: string } | undefined)?.code ?? ''));
  };

  socket.onclose = (event) => {
    closed = true;
    failAll(new MeetError('meet.unavailable'));
    closeCb(event.code, event.reason);
  };

  return {
    async request<M extends Method>(method: M, data: Data<M>): Promise<Reply<M>> {
      await Promise.race([
        opened,
        new Promise<never>((_, reject) =>
          window.setTimeout(() => reject(new MeetError('meet.unavailable')), REQUEST_TIMEOUT_MS),
        ),
      ]);
      if (closed) throw new MeetError('meet.unavailable');
      const id = nextId++;
      return new Promise<Reply<M>>((resolve, reject) => {
        const timer = window.setTimeout(() => {
          pending.delete(id);
          reject(new MeetError('meet.unavailable'));
        }, REQUEST_TIMEOUT_MS);
        pending.set(id, { resolve: resolve as (d: unknown) => void, reject, timer });
        socket.send(JSON.stringify({ id, method, data }));
      });
    },
    onNotice(cb: (notice: ServerNotice) => void) {
      noticeCb = cb;
    },
    onClose(cb: (code: number, reason: string) => void) {
      closeCb = cb;
    },
    close() {
      socket.onclose = null;
      socket.onmessage = null;
      closed = true;
      failAll(new MeetError('meet.unavailable'));
      socket.close();
    },
  };
}

export type SignalingClient = ReturnType<typeof createSignalingClient>;

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface Frame {
  id?: number;
  ok?: boolean;
  data?: any;
  error?: { code: string };
  notice?: string;
  rev?: number;
}

export interface WsClient {
  socket: WebSocket;
  inbox: Frame[];
  closed: Promise<{ code: number; reason: string }>;
  request(method: string, data?: unknown): Promise<Frame>;
  next(notice: string, timeoutMs?: number): Promise<Frame>;
  sendRaw(text: string): void;
}

export async function openClient(url: string): Promise<WsClient> {
  const socket = new WebSocket(url);
  const inbox: Frame[] = [];
  const pending = new Map<number, (f: Frame) => void>();
  const closed = new Promise<{ code: number; reason: string }>((resolve) =>
    socket.addEventListener('close', (e) => resolve({ code: e.code, reason: e.reason })),
  );
  socket.addEventListener('message', (e) => {
    const f = JSON.parse(String(e.data)) as Frame;
    if (f.id !== undefined && pending.has(f.id)) pending.get(f.id)?.(f);
    else inbox.push(f);
  });
  await new Promise<void>((resolve, reject) => {
    socket.addEventListener('open', () => resolve());
    socket.addEventListener('error', () => reject(new Error('socket error')));
  });
  let seq = 0;
  return {
    socket,
    inbox,
    closed,
    request(method, data = {}) {
      const id = ++seq;
      return new Promise((resolve) => {
        pending.set(id, resolve);
        socket.send(JSON.stringify({ id, method, data }));
      });
    },
    async next(notice, timeoutMs = 3000) {
      const until = Date.now() + timeoutMs;
      for (;;) {
        const i = inbox.findIndex((f) => f.notice === notice);
        if (i >= 0) return inbox.splice(i, 1)[0] as Frame;
        if (Date.now() > until) throw new Error(`no ${notice} notice`);
        await new Promise((r) => setTimeout(r, 10));
      }
    },
    sendRaw: (text) => socket.send(text),
  };
}

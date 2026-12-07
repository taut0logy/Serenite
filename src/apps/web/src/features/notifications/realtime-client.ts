import { RtServerFrame } from '@serenite/contracts';
import { reconnectDelay, shouldReconnect } from './reconnect-delay';

type Notification = Extract<RtServerFrame, { type: 'notification' }>;

interface Options {
  url: string;
  token: () => Promise<string>;
  onNotification(n: Notification): void;
  onReady(): void;
  socketFactory?: (url: string) => WebSocket;
  events?: EventTarget;
}

const UNAUTHORIZED = 4401;

export function createRealtimeClient(opts: Options) {
  const factory = opts.socketFactory ?? ((url) => new WebSocket(url));
  const events = opts.events ?? (typeof window === 'undefined' ? undefined : window);
  let socket: WebSocket | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let attempt = 0;
  let unauthorized = 0;
  let running = false;

  const sendAuth = async (ws: WebSocket) => {
    try {
      ws.send(JSON.stringify({ type: 'auth', token: await opts.token() }));
    } catch (error) {
      if ((error as { status?: unknown }).status === 401) stop();
      else ws.close();
    }
  };

  const handle = (ws: WebSocket, data: unknown) => {
    let frame: RtServerFrame;
    try {
      frame = RtServerFrame.parse(JSON.parse(String(data)));
    } catch {
      return;
    }
    if (frame.type === 'reauth') void sendAuth(ws);
    else if (frame.type === 'notification') opts.onNotification(frame);
    else {
      attempt = 0;
      unauthorized = 0;
      opts.onReady();
    }
  };

  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(connect, reconnectDelay(attempt++));
  };

  function connect() {
    timer = undefined;
    if (!running) return;
    const ws = factory(opts.url);
    socket = ws;
    ws.onopen = () => void sendAuth(ws);
    ws.onmessage = (event) => handle(ws, event.data);
    ws.onclose = (event) => {
      if (socket !== ws) return;
      socket = null;
      if (!shouldReconnect(event.code, event.reason)) return stop();
      if (event.code === UNAUTHORIZED && ++unauthorized > 1) return stop();
      schedule();
    };
  }

  const goOffline = () => {
    const ws = socket;
    socket = null;
    ws?.close();
    schedule();
  };
  const goOnline = () => {
    if (socket) return;
    clearTimeout(timer);
    connect();
  };

  function stop() {
    running = false;
    clearTimeout(timer);
    events?.removeEventListener('offline', goOffline);
    events?.removeEventListener('online', goOnline);
    const ws = socket;
    socket = null;
    ws?.close();
  }

  return {
    start() {
      if (running) return;
      running = true;
      attempt = 0;
      unauthorized = 0;
      events?.addEventListener('offline', goOffline);
      events?.addEventListener('online', goOnline);
      connect();
    },
    stop,
  };
}

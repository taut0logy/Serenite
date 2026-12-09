import type { Line, Notebook } from './companion-codec';

export type Expression =
  | 'neutral'
  | 'warm'
  | 'happy'
  | 'encouraging'
  | 'listening'
  | 'thinking'
  | 'concerned'
  | 'serious'
  | 'speaking';

export const EXPRESSIONS: readonly Expression[] = [
  'neutral',
  'warm',
  'happy',
  'encouraging',
  'listening',
  'thinking',
  'concerned',
  'serious',
  'speaking',
];

export interface SafetyFrame {
  type: 'safety';
  level: number;
  resources: boolean;
  responderOffered: boolean;
  countdownEndsAt?: string;
  contactsAlerted?: boolean;
}

export type ServerFrame =
  | { type: 'ready' }
  | { type: 'reply_start'; turnId: string; expression: Expression }
  | { type: 'reply_delta'; text: string }
  | { type: 'expression'; id: Expression }
  | { type: 'reply_end'; turnId: string }
  | { type: 'transcript'; text: string; final: boolean }
  | SafetyFrame
  | { type: 'error'; code: string };

export interface StartContext {
  notebook: Notebook;
  diary?: { daily: string[]; weekly: string[]; monthly: string[] };
  followUps: string[];
  history: Line[];
}

export const CLOSE_UNAUTHORIZED = 4401;
export const CLOSE_REPLACED = 4409;

const isExpression = (v: unknown): v is Expression => EXPRESSIONS.includes(v as Expression);
const str = (v: unknown): v is string => typeof v === 'string';

export function parseFrame(raw: unknown): ServerFrame | null {
  let f: Record<string, unknown>;
  try {
    f = JSON.parse(String(raw)) as Record<string, unknown>;
  } catch {
    return null;
  }
  switch (f?.type) {
    case 'ready':
      return { type: 'ready' };
    case 'reply_start':
      return str(f.turnId) && isExpression(f.expression)
        ? { type: 'reply_start', turnId: f.turnId, expression: f.expression }
        : null;
    case 'reply_delta':
      return str(f.text) ? { type: 'reply_delta', text: f.text } : null;
    case 'expression':
      return isExpression(f.id) ? { type: 'expression', id: f.id } : null;
    case 'reply_end':
      return str(f.turnId) ? { type: 'reply_end', turnId: f.turnId } : null;
    case 'transcript':
      return str(f.text) ? { type: 'transcript', text: f.text, final: f.final === true } : null;
    case 'error':
      return str(f.code) ? { type: 'error', code: f.code } : null;
    case 'safety':
      return typeof f.level === 'number'
        ? {
            type: 'safety',
            level: f.level,
            resources: f.resources === true,
            responderOffered: f.responderOffered === true,
            ...(str(f.countdownEndsAt) && { countdownEndsAt: f.countdownEndsAt }),
            ...(typeof f.contactsAlerted === 'boolean' && { contactsAlerted: f.contactsAlerted }),
          }
        : null;
    default:
      return null;
  }
}

export interface LiveOptions {
  url: string;
  token: () => Promise<string>;
  onFrame(frame: ServerFrame): void;
  onClose(code: number): void;
  onAudio?(audio: ArrayBuffer): void;
  socketFactory?: (url: string) => WebSocket;
}

export interface LiveClient {
  start(conversationId: string, context: StartContext, mode?: 'text' | 'voice'): void;
  sendText(turnId: string, text: string): void;
  sendAudio(pcm: Int16Array): void;
  bargeIn(): void;
  notNow(): void;
  end(): void;
  close(): void;
}

export const liveUrl = (loc: Pick<Location, 'protocol' | 'host'>) =>
  `${loc.protocol === 'https:' ? 'wss' : 'ws'}://${loc.host}/v1/assistant/live`;

export function openLive(opts: LiveOptions): LiveClient {
  const ws = (opts.socketFactory ?? ((u) => new WebSocket(u)))(opts.url);
  ws.binaryType = 'arraybuffer';
  const queue: string[] = [];
  let authed = false;
  let closed = false;
  const raw = (frame: object) => {
    const text = JSON.stringify(frame);
    if (authed) ws.send(text);
    else queue.push(text);
  };
  ws.onopen = () => {
    opts.token().then(
      (token) => {
        if (closed) return;
        ws.send(JSON.stringify({ type: 'auth', token }));
        authed = true;
        queue.splice(0).forEach((q) => ws.send(q));
      },
      () => ws.close(CLOSE_UNAUTHORIZED, 'token'),
    );
  };
  ws.onmessage = (event) => {
    if (event.data instanceof ArrayBuffer) return opts.onAudio?.(event.data);
    const frame = parseFrame(event.data);
    if (frame) opts.onFrame(frame);
  };
  ws.onclose = (event) => {
    closed = true;
    opts.onClose(event.code);
  };
  return {
    start: (conversationId, context, mode = 'text') =>
      raw({ type: 'start', conversationId, mode, context }),
    sendText: (turnId, text) => raw({ type: 'user_text', turnId, text }),
    sendAudio: (pcm) => {
      if (authed && ws.readyState === WebSocket.OPEN) ws.send(new Int16Array(pcm).buffer);
    },
    bargeIn: () => raw({ type: 'barge_in' }),
    notNow: () => raw({ type: 'not_now' }),
    end: () => raw({ type: 'end' }),
    close: () => {
      closed = true;
      ws.onclose = null;
      ws.close();
    },
  };
}

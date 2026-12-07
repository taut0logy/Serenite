import type { RtCloseReason, RtServerFrame } from '@serenite/contracts';

export interface RtChannel {
  send(frame: RtServerFrame): void;
  close(code: number, reason: RtCloseReason): void;
}

export interface VerifiedToken {
  userId: string;
  sessionId: string;
  exp: Date;
}

export class TokenRejected extends Error {
  constructor(readonly expired: boolean) {
    super(expired ? 'token_expired' : 'token_invalid');
  }
}

export interface RtSocket {
  isOpen(): boolean;
  send(text: string): void;
  close(code: number, reason: string): void;
  terminate(): void;
  ping(): void;
}

export interface Timers {
  after(ms: number, fn: () => void): () => void;
  every(ms: number, fn: () => void): () => void;
}

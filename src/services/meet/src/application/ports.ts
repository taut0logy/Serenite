import type {
  EventDef,
  MeetErrorCode,
  ServerNotice,
  ServerReply,
  TerminalReason,
} from '@serenite/contracts';

export type Clock = () => Date;
export type LeftReason =
  | 'left'
  | 'disconnected'
  | 'removed'
  | 'paused'
  | 'membership_ended'
  | 'account_deleted'
  | 'replaced'
  | 'meeting_ended'
  | 'time_up'
  | 'facilitator_absent'
  | 'media_failed'
  | 'restart';
export type EndReason = 'facilitator' | 'time_up';
export type Role = 'facilitator' | 'participant';

export class MeetError extends Error {
  constructor(readonly code: MeetErrorCode) {
    super(code);
    this.name = 'MeetError';
  }
}

export interface Admission {
  userId: string;
  name: string;
  role: Role;
  occurrenceId: string;
  groupId: string;
  starts: Date;
  ends: Date;
  hosted: boolean;
  capacity: number;
}

export interface Meeting {
  occurrenceId: string;
  groupId: string;
  startsAt: Date;
  endsAt: Date;
  hosted: boolean;
  startedAt: Date | null;
  endedAt: Date | null;
  endReason: EndReason | null;
  version: number;
}

export interface MeetEvent {
  def: EventDef<never>;
  subject: string;
  aggregateVersion: number;
  data: unknown;
}

export interface JoinTokenVerifier {
  verify(token: string): Promise<Admission & { jti: string; expiresAt: Date; issuedAt: Date }>;
}

export interface JtiLedger {
  consume(jti: string, expiresAt: Date): Promise<boolean>;
  release(jti: string): Promise<void>;
  prune(now: Date): Promise<number>;
}

export interface SessionPasses {
  issue(a: Admission, now: Date): Promise<string>;
  verify(pass: string): Promise<Admission & { issuedAt: Date }>;
}

export interface MeetingStore {
  ensure(a: Admission): Promise<Meeting>;
  get(occurrenceId: string): Promise<Meeting | null>;
  markStarted(occurrenceId: string, at: Date, events: MeetEvent[]): Promise<void>;
  markEnded(occurrenceId: string, at: Date, reason: EndReason, events: MeetEvent[]): Promise<void>;
  due(now: Date): Promise<Meeting[]>;
}

export interface AttendanceStore {
  open(a: Admission, at: Date, events: MeetEvent[]): Promise<string>;
  close(id: string, at: Date, reason: LeftReason, events: MeetEvent[]): Promise<boolean>;
  lastReason(userId: string, occurrenceId: string): Promise<LeftReason | null | 'none'>;
  closeAllOpen(at: Date, reason: LeftReason, events: MeetEvent[]): Promise<number>;
  closeOpenOf(userId: string, at: Date, reason: LeftReason): Promise<number>;
  revoke(userId: string, groupId: string | null, reason: LeftReason, at: Date): Promise<void>;
  // A credential issued after a revocation was re-authorized, so only later revocations block it.
  isBlocked(userId: string, groupId: string, issuedAt: Date): Promise<boolean>;
  pruneRevocations(before: Date): Promise<number>;
  isPurged(userId: string): Promise<boolean>;
  purge(userId: string, events: MeetEvent[]): Promise<void>;
}

export type SfuParams = Record<string, unknown>;
export type MediaSource = 'mic' | 'cam' | 'screen';

export interface SfuRoom {
  readonly rtpCapabilities: SfuParams;
  createTransport(peerId: string, direction: 'send' | 'recv'): Promise<{ id: string } & SfuParams>;
  connectTransport(peerId: string, transportId: string, dtls: SfuParams): Promise<void>;
  restartIce(peerId: string, transportId: string): Promise<SfuParams>;
  produce(
    peerId: string,
    transportId: string,
    kind: 'audio' | 'video',
    rtp: SfuParams,
    source: MediaSource,
  ): Promise<string>;
  setProducerPaused(producerId: string, paused: boolean): Promise<void>;
  closeProducer(producerId: string): Promise<void>;
  consume(
    peerId: string,
    producerId: string,
    caps: SfuParams,
  ): Promise<({ id: string; producerId: string; kind: 'audio' | 'video' } & SfuParams) | null>;
  setConsumerPaused(consumerId: string, paused: boolean): Promise<void>;
  setConsumerLayer(consumerId: string, layer: 0 | 1 | 2): Promise<void>;
  closePeer(peerId: string): Promise<void>;
  onDominantSpeaker(cb: (peerId: string | null) => void): void;
  onConsumerClosed(cb: (peerId: string, consumerId: string) => void): void;
  close(): Promise<void>;
}

export interface SfuStats {
  workers: number;
  rooms: number;
  egressBytes: number;
  cpuMicros: number;
}

export interface Sfu {
  openRoom(roomId: string): Promise<SfuRoom>;
  onRoomLost(cb: (roomId: string) => void): void;
  stats(): Promise<SfuStats>;
  ready(): boolean;
  close(): Promise<void>;
}

export interface PeerChannel {
  isOpen(): boolean;
  send(message: ServerReply | ServerNotice): void;
  close(code: number, reason: TerminalReason | MeetErrorCode): void;
}

export interface Timers {
  after(ms: number, fn: () => void): () => void;
}

export interface IceServer {
  urls: string[];
  username?: string;
  credential?: string;
}

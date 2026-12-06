import type { LiveRoom } from './live-room.js';
import type { KeyedLock } from './keyed-lock.js';
import type { RoomRegistry } from './room-registry.js';
import type {
  AttendanceStore,
  Clock,
  JoinTokenVerifier,
  IceServer,
  JtiLedger,
  MeetingStore,
  PeerChannel,
  SessionPasses,
  Timers,
} from './ports.js';

export interface MeetDeps {
  verifier: JoinTokenVerifier;
  ledger: JtiLedger;
  passes: SessionPasses;
  meetings: MeetingStore;
  attendance: AttendanceStore;
  registry: RoomRegistry;
  locks: KeyedLock;
  timers: Timers;
  clock: Clock;
  newId: () => string;
  iceServers: (now: Date) => IceServer[];
  graceMs: number;
  endWarningMs: number;
  facilitatorAbsenceMs: number;
  log: (fields: Record<string, unknown>, msg: string) => void;
}

export interface Conn {
  channel: PeerChannel;
  ref: { room: LiveRoom; peerId: string } | null;
}

export const iceFor = (deps: MeetDeps, now: Date): Array<Record<string, unknown>> =>
  deps.iceServers(now).map((s) => ({ ...s }));

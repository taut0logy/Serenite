import type { PeerView, RoomSnapshot, ServerNotice, TerminalReason } from '@serenite/contracts';
import { planConsumers, type Layer } from '../domain/consumer-plan.js';
import type { ChatMessage } from '../domain/chat-log.js';
import { pollView, type Poll } from '../domain/poll.js';
import { canModerate } from '../domain/admission.js';
import { newRoom, next, type PeerState, type RoomState } from '../domain/room-state.js';
import { createKeyedLock } from './keyed-lock.js';
import type { Admission, MediaSource, PeerChannel, SfuParams, SfuRoom } from './ports.js';

export const TERMINAL_CODE: Record<TerminalReason, number> = {
  denied: 4403,
  removed: 4403,
  paused: 4403,
  membership_ended: 4403,
  account_deleted: 4403,
  replaced: 4409,
  ended: 4410,
  time_up: 4410,
  facilitator_absent: 4410,
  media_failed: 1011,
};

type Distribute<N> = N extends { notice: string } ? Omit<N, 'rev'> : never;
export type NoticeInput = Distribute<ServerNotice>;

const STATE_NOTICES: ReadonlySet<string> = new Set([
  'waiting.list',
  'peer.joined',
  'peer.left',
  'peer.updated',
  'producer.new',
  'producer.closed',
  'producer.paused',
  'producer.resumed',
  'chat.state',
  'poll.state',
  'room.notice',
]);

export interface ProducerRec {
  id: string;
  peerId: string;
  kind: 'audio' | 'video';
  source: MediaSource;
  paused: boolean;
}

interface ConsumerRec {
  producerId: string;
  wanted: boolean;
  attached: boolean;
  paused: boolean;
  layer: Layer | null;
}

export interface PeerExtra {
  admission: Admission;
  attendanceId: string | null;
  rtp: SfuParams | null;
  transports: Map<string, 'send' | 'recv'>;
  viewport: { visible: Array<{ producerId: string; width: number }>; pinned: string[] };
  consumers: Map<string, ConsumerRec>;
  producers: Set<string>;
  cancelGrace: (() => void) | null;
  graceGen: object | null;
}

export const newExtra = (admission: Admission): PeerExtra => ({
  admission,
  attendanceId: null,
  rtp: null,
  transports: new Map(),
  viewport: { visible: [], pinned: [] },
  consumers: new Map(),
  producers: new Set(),
  cancelGrace: null,
  graceGen: null,
});

export const peerView = (p: PeerState): PeerView => ({
  id: p.id,
  name: p.name,
  role: p.role,
  mic: p.mic,
  cam: p.cam,
  hand: p.hand,
  sharing: p.sharing,
  connected: p.connected,
});

export class LiveRoom {
  state: RoomState;
  ends: Date;
  started = false;
  dominant: string | null = null;
  notice: { kind: 'time_warning' | 'facilitator_absent'; until: Date } | null = null;
  chat: ChatMessage[] = [];
  poll: Poll | null = null;
  warned = false;
  timed = false;
  absence: { cancel: () => void } | null = null;
  readonly cancels: Array<() => void> = [];
  readonly channels = new Map<string, PeerChannel>();
  readonly extras = new Map<string, PeerExtra>();
  readonly producers = new Map<string, ProducerRec>();
  readonly lock = createKeyedLock();

  constructor(
    readonly sfu: SfuRoom,
    a: Admission,
    private readonly mode: 'viewport' | 'all',
    readonly denied: Set<string> = new Set(),
  ) {
    this.state = newRoom(a);
    this.ends = a.ends;
    sfu.onConsumerClosed((peerId, consumerId) => {
      this.extras.get(peerId)?.consumers.delete(consumerId);
      this.notify({ notice: 'consumer.closed', data: { consumerId } }, [peerId]);
    });
    sfu.onDominantSpeaker((peerId) => {
      this.dominant = peerId;
      this.notify({ notice: 'speaker', data: { peerId } });
      this.refreshSoon();
    });
  }

  dispose(): void {
    for (const cancel of this.cancels.splice(0)) cancel();
    this.absence?.cancel();
    this.absence = null;
  }

  serial<T>(fn: () => Promise<T>): Promise<T> {
    return this.lock.run('room', fn);
  }

  admittedIds(): string[] {
    return [...this.state.peers.keys()].filter((id) => this.channels.has(id));
  }

  moderatorIds(): string[] {
    return this.admittedIds().filter((id) => canModerate(this.state, id, 'admit'));
  }

  notify(n: NoticeInput, to: Iterable<string> = this.admittedIds()): void {
    const msg = (STATE_NOTICES.has(n.notice) ? { ...n, rev: this.state.rev } : n) as ServerNotice;
    for (const id of to) this.channels.get(id)?.send(msg);
  }

  bump(): void {
    this.state = next(this.state);
  }

  patchPeer(peerId: string, patch: Partial<PeerState>): void {
    const peer = this.state.peers.get(peerId);
    if (!peer) return;
    const peers = new Map(this.state.peers).set(peerId, { ...peer, ...patch });
    this.state = next(this.state, { peers });
  }

  waitingFor(peerId: string): Array<{ id: string; name: string }> {
    if (!canModerate(this.state, peerId, 'admit')) return [];
    return [...this.state.waiting.values()].map((w) => ({ id: w.peerId, name: w.name }));
  }

  broadcastWaiting(except?: string): void {
    for (const id of this.admittedIds()) {
      if (id === except) continue;
      this.notify({ notice: 'waiting.list', data: { waiting: this.waitingFor(id) } }, [id]);
    }
  }

  selfView(peerId: string): PeerView {
    const self = this.state.peers.get(peerId);
    if (!self) throw new Error('peer is not admitted');
    return peerView(self);
  }

  snapshotFor(peerId: string): RoomSnapshot {
    const self = this.state.peers.get(peerId);
    if (!self) throw new Error('snapshot for a peer that is not admitted');
    return {
      rev: this.state.rev,
      self: peerView(self),
      peers: [...this.state.peers.values()].map(peerView),
      producers: [...this.producers.values()].map((p) => ({
        id: p.id,
        peerId: p.peerId,
        kind: p.kind,
        source: p.source,
        paused: p.paused,
      })),
      chat: this.chat.map((m) => ({ ...m, at: new Date(m.at).toISOString() })),
      poll: this.poll ? pollView(this.poll, self.userId) : null,
      waiting: this.waitingFor(peerId),
      flags: { ...this.state.flags },
      hosted: this.state.hosted,
      endsAt: this.ends.toISOString(),
      notice: this.notice && {
        kind: this.notice.kind,
        until: this.notice.until.toISOString(),
      },
    };
  }

  terminate(peerId: string, reason: TerminalReason): void {
    const ch = this.channels.get(peerId);
    this.channels.delete(peerId);
    ch?.send({ notice: 'terminal', data: { reason } });
    ch?.close(TERMINAL_CODE[reason], reason);
  }

  async closeMedia(peerId: string): Promise<string[]> {
    const x = this.extras.get(peerId);
    const closed = [...(x?.producers ?? [])];
    for (const id of closed) this.producers.delete(id);
    x?.producers.clear();
    x?.consumers.clear();
    x?.transports.clear();
    await this.sfu.closePeer(peerId);
    return closed;
  }

  refreshSoon(only?: string): void {
    setImmediate(() => void this.refreshConsumers(only).catch(() => undefined));
  }

  refreshConsumers(only?: string): Promise<void> {
    return this.lock.run('consumers', async () => {
      const all = [...this.producers.values()];
      const plain = all.map((p) => ({
        producerId: p.id,
        peerId: p.peerId,
        kind: p.kind,
        source: p.source,
      }));
      for (const [id, peer] of this.state.peers) {
        const x = this.extras.get(id);
        if ((only && id !== only) || !peer.connected || !x?.rtp) continue;
        if (![...x.transports.values()].includes('recv')) continue;
        const plan = planConsumers({
          ownPeerId: id,
          producers: plain,
          viewport: x.viewport,
          dominantPeerId: this.dominant,
          mode: this.mode,
        });
        for (const p of all) {
          if (p.peerId === id) continue;
          const layer = plan.video.get(p.id) ?? null;
          const wanted = p.kind === 'audio' ? plan.audio.has(p.id) : layer !== null;
          await this.reconcile(id, x, p, wanted, layer);
        }
      }
    });
  }

  private async reconcile(
    peerId: string,
    x: PeerExtra,
    p: ProducerRec,
    wanted: boolean,
    layer: Layer | null,
  ): Promise<void> {
    let entry = [...x.consumers].find(([, c]) => c.producerId === p.id);
    if (!entry) {
      if (!wanted || !x.rtp) return;
      const made = await this.sfu.consume(peerId, p.id, x.rtp);
      if (!made || this.extras.get(peerId) !== x) return;
      const rec: ConsumerRec = {
        producerId: p.id,
        wanted: true,
        attached: false,
        paused: true,
        layer: null,
      };
      x.consumers.set(made.id, rec);
      this.notify(
        {
          notice: 'consumer.new',
          data: {
            id: made.id,
            producerId: p.id,
            peerId: p.peerId,
            kind: p.kind,
            source: p.source,
            rtpParameters: (made['rtpParameters'] ?? {}) as SfuParams,
            paused: true,
          },
        },
        [peerId],
      );
      entry = [made.id, rec];
    }
    const [id, c] = entry;
    c.wanted = wanted;
    if (layer !== null && c.layer !== layer) {
      c.layer = layer;
      await this.sfu.setConsumerLayer(id, layer);
    }
    if (!wanted && !c.paused) {
      c.paused = true;
      await this.sfu.setConsumerPaused(id, true);
      this.notify({ notice: 'consumer.paused', data: { consumerId: id } }, [peerId]);
    } else if (wanted && c.attached && c.paused) {
      c.paused = false;
      await this.sfu.setConsumerPaused(id, false);
      this.notify({ notice: 'consumer.resumed', data: { consumerId: id } }, [peerId]);
    }
  }

  async resumeConsumer(peerId: string, consumerId: string): Promise<boolean> {
    const c = this.extras.get(peerId)?.consumers.get(consumerId);
    if (!c) return false;
    c.attached = true;
    if (c.wanted && c.paused) {
      c.paused = false;
      await this.sfu.setConsumerPaused(consumerId, false);
    }
    return true;
  }
}

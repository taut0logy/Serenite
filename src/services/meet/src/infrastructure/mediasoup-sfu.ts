import { createWorker, type types } from 'mediasoup';
import type { MediaSource, Sfu, SfuParams, SfuRoom, SfuStats } from '../application/ports.js';
import { mediaCodecs } from './media-codecs.js';

export interface MediasoupConfig {
  workers: number;
  rtcPortBase: number;
  announcedAddress: string;
  logLevel: types.WorkerLogLevel;
}

export type MediasoupSfu = Sfu & { workerPids(): number[] };

interface Slot {
  worker: types.Worker;
  server: types.WebRtcServer;
  rooms: Set<string>;
  consumers: number;
  alive: boolean;
}

const asParams = (v: unknown): SfuParams => v as SfuParams;

const listenInfos = (port: number, announcedAddress: string): types.TransportListenInfo[] =>
  (['udp', 'tcp'] as const).map((protocol) => ({
    protocol,
    ip: '0.0.0.0',
    announcedAddress,
    port,
  }));

export async function createMediasoupSfu(cfg: MediasoupConfig): Promise<MediasoupSfu> {
  const slots: Slot[] = [];
  const rooms = new Map<string, MediasoupRoom>();
  const lost: Array<(roomId: string) => void> = [];
  let closing = false;

  for (let i = 0; i < cfg.workers; i++) {
    const worker = await createWorker({ logLevel: cfg.logLevel });
    const server = await worker.createWebRtcServer({
      listenInfos: listenInfos(cfg.rtcPortBase + i, cfg.announcedAddress),
    });
    const slot: Slot = { worker, server, rooms: new Set(), consumers: 0, alive: true };
    worker.on('died', () => {
      slot.alive = false;
      if (closing) return;
      for (const roomId of [...slot.rooms]) {
        const room = rooms.get(roomId);
        rooms.delete(roomId);
        slot.rooms.delete(roomId);
        room?.markLost();
        for (const cb of lost) cb(roomId);
      }
    });
    slots.push(slot);
  }

  const pick = (): Slot | undefined =>
    slots
      .filter((s) => s.alive)
      .sort((a, b) => a.consumers - b.consumers || a.rooms.size - b.rooms.size)[0];

  return {
    workerPids: () => slots.map((s) => s.worker.pid),
    ready: () => slots.some((s) => s.alive),
    onRoomLost: (cb) => void lost.push(cb),
    async openRoom(roomId) {
      const existing = rooms.get(roomId);
      if (existing) return existing;
      const slot = pick();
      if (!slot) throw new Error('no media worker alive');
      const router = await slot.worker.createRouter({ mediaCodecs });
      const observer = await router.createActiveSpeakerObserver();
      const room = new MediasoupRoom(slot, router, observer, () => {
        rooms.delete(roomId);
        slot.rooms.delete(roomId);
      });
      rooms.set(roomId, room);
      slot.rooms.add(roomId);
      return room;
    },
    async stats(): Promise<SfuStats> {
      const live = slots.filter((s) => s.alive);
      const usage = await Promise.all(live.map((s) => s.worker.getResourceUsage()));
      const egress = await Promise.all([...rooms.values()].map((r) => r.egressBytes()));
      return {
        workers: live.length,
        rooms: rooms.size,
        egressBytes: egress.reduce((a, b) => a + b, 0),
        cpuMicros: usage.reduce((a, u) => a + (u.ru_utime + u.ru_stime) * 1000, 0),
      };
    },
    close() {
      closing = true;
      for (const s of slots) if (s.alive) s.worker.close();
      return Promise.resolve();
    },
  };
}

class MediasoupRoom implements SfuRoom {
  private readonly transports = new Map<string, Map<string, types.WebRtcTransport>>();
  private readonly producers = new Map<string, types.Producer>();
  private readonly consumers = new Map<string, types.Consumer>();
  private readonly speakerCbs: Array<(peerId: string | null) => void> = [];
  private readonly closedCbs: Array<(peerId: string, consumerId: string) => void> = [];
  private closed = false;

  constructor(
    private readonly slot: Slot,
    private readonly router: types.Router,
    private readonly observer: types.ActiveSpeakerObserver,
    private readonly onClosed: () => void,
  ) {
    observer.on('dominantspeaker', ({ producer }) => {
      const peerId = (producer.appData as { peerId?: string }).peerId ?? null;
      for (const cb of this.speakerCbs) cb(peerId);
    });
  }

  get rtpCapabilities(): SfuParams {
    return asParams(this.router.rtpCapabilities);
  }

  private transport(peerId: string, id: string): types.WebRtcTransport {
    const t = this.transports.get(peerId)?.get(id);
    if (!t) throw new Error('unknown transport');
    return t;
  }

  async createTransport(peerId: string, direction: 'send' | 'recv') {
    const t = await this.router.createWebRtcTransport({
      webRtcServer: this.slot.server,
      enableUdp: true,
      enableTcp: true,
      preferUdp: true,
      initialAvailableOutgoingBitrate: 1_000_000,
      appData: { peerId, direction },
    });
    if (direction === 'send') await t.setMaxIncomingBitrate(2_500_000);
    const mine = this.transports.get(peerId) ?? new Map<string, types.WebRtcTransport>();
    mine.set(t.id, t);
    this.transports.set(peerId, mine);
    t.observer.on('close', () => mine.delete(t.id));
    return {
      id: t.id,
      iceParameters: asParams(t.iceParameters),
      iceCandidates: asParams(t.iceCandidates),
      dtlsParameters: asParams(t.dtlsParameters),
    };
  }

  async connectTransport(peerId: string, transportId: string, dtls: SfuParams) {
    await this.transport(peerId, transportId).connect({
      dtlsParameters: dtls as unknown as types.DtlsParameters,
    });
  }

  async restartIce(peerId: string, transportId: string) {
    return asParams(await this.transport(peerId, transportId).restartIce());
  }

  async produce(
    peerId: string,
    transportId: string,
    kind: 'audio' | 'video',
    rtp: SfuParams,
    source: MediaSource,
  ) {
    const t = this.transport(peerId, transportId);
    const producer = await t.produce({
      kind,
      rtpParameters: rtp as unknown as types.RtpParameters,
      appData: { peerId, source },
    });
    this.producers.set(producer.id, producer);
    producer.observer.on('close', () => this.producers.delete(producer.id));
    if (kind === 'audio') await this.observer.addProducer({ producerId: producer.id });
    return producer.id;
  }

  async setProducerPaused(producerId: string, paused: boolean) {
    const p = this.producers.get(producerId);
    if (paused) await p?.pause();
    else await p?.resume();
  }

  closeProducer(producerId: string) {
    this.producers.get(producerId)?.close();
    return Promise.resolve();
  }

  async consume(peerId: string, producerId: string, caps: SfuParams) {
    const producer = this.producers.get(producerId);
    const rtpCapabilities = caps as unknown as types.RtpCapabilities;
    if (!producer || !this.router.canConsume({ producerId, rtpCapabilities })) return null;
    const recv = [...(this.transports.get(peerId)?.values() ?? [])].find(
      (t) => (t.appData as { direction?: string }).direction === 'recv',
    );
    if (!recv) return null;
    const consumer = await recv.consume({ producerId, rtpCapabilities, paused: true });
    this.consumers.set(consumer.id, consumer);
    this.slot.consumers++;
    consumer.observer.on('close', () => {
      this.consumers.delete(consumer.id);
      this.slot.consumers--;
    });
    consumer.on('producerclose', () => {
      for (const cb of this.closedCbs) cb(peerId, consumer.id);
    });
    return {
      id: consumer.id,
      producerId,
      kind: consumer.kind,
      type: consumer.type,
      rtpParameters: asParams(consumer.rtpParameters),
    };
  }

  async setConsumerPaused(consumerId: string, paused: boolean) {
    const c = this.consumers.get(consumerId);
    if (paused) await c?.pause();
    else await c?.resume();
  }

  async setConsumerLayer(consumerId: string, layer: 0 | 1 | 2) {
    const c = this.consumers.get(consumerId);
    if (c && c.type !== 'simple') await c.setPreferredLayers({ spatialLayer: layer });
  }

  closePeer(peerId: string) {
    const mine = this.transports.get(peerId);
    this.transports.delete(peerId);
    for (const t of [...(mine?.values() ?? [])]) t.close();
    return Promise.resolve();
  }

  onDominantSpeaker(cb: (peerId: string | null) => void) {
    this.speakerCbs.push(cb);
  }

  onConsumerClosed(cb: (peerId: string, consumerId: string) => void) {
    this.closedCbs.push(cb);
  }

  async egressBytes(): Promise<number> {
    const all = [...this.transports.values()].flatMap((m) => [...m.values()]);
    const stats = await Promise.all(all.map((t) => t.getStats().catch(() => [])));
    return stats.flat().reduce((a, s) => a + s.bytesSent, 0);
  }

  markLost() {
    this.closed = true;
  }

  close() {
    if (!this.closed) {
      this.closed = true;
      this.router.close();
      this.onClosed();
    }
    return Promise.resolve();
  }
}

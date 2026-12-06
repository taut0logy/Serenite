/* eslint-disable @typescript-eslint/require-await, @typescript-eslint/no-unused-vars */
import type {
  MediaSource,
  Sfu,
  SfuParams,
  SfuRoom,
  SfuStats,
} from '../../src/application/ports.js';

interface FakeProducer {
  id: string;
  peerId: string;
  kind: 'audio' | 'video';
  source: MediaSource;
  paused: boolean;
}
interface FakeConsumer {
  id: string;
  peerId: string;
  producerId: string;
  paused: boolean;
  layer: number | null;
}

export class FakeSfuRoom implements SfuRoom {
  readonly rtpCapabilities: SfuParams = { codecs: [] };
  readonly calls: string[] = [];
  readonly producers = new Map<string, FakeProducer>();
  readonly consumers = new Map<string, FakeConsumer>();
  readonly transports = new Map<string, { peerId: string; direction: 'send' | 'recv' }>();
  closed = false;
  private seq = 0;
  private speaker: Array<(peerId: string | null) => void> = [];
  private consumerClosed: Array<(peerId: string, consumerId: string) => void> = [];

  constructor(readonly roomId: string) {}

  private next(prefix: string): string {
    return `${prefix}-${++this.seq}`;
  }

  async createTransport(peerId: string, direction: 'send' | 'recv') {
    const id = this.next('t');
    this.transports.set(id, { peerId, direction });
    this.calls.push(`createTransport ${peerId} ${direction}`);
    return { id, iceParameters: {}, iceCandidates: [], dtlsParameters: {} };
  }

  async connectTransport(peerId: string, transportId: string) {
    this.calls.push(`connectTransport ${peerId} ${transportId}`);
  }

  async restartIce(peerId: string, transportId: string) {
    this.calls.push(`restartIce ${peerId} ${transportId}`);
    return {};
  }

  async produce(
    peerId: string,
    transportId: string,
    kind: 'audio' | 'video',
    _rtp: SfuParams,
    source: MediaSource,
  ) {
    const id = this.next('p');
    this.producers.set(id, { id, peerId, kind, source, paused: false });
    this.calls.push(`produce ${peerId} ${transportId} ${kind} ${source}`);
    return id;
  }

  async setProducerPaused(producerId: string, paused: boolean) {
    const p = this.producers.get(producerId);
    if (p) p.paused = paused;
    this.calls.push(`setProducerPaused ${producerId} ${paused}`);
  }

  async closeProducer(producerId: string) {
    this.calls.push(`closeProducer ${producerId}`);
    this.dropProducer(producerId);
  }

  async consume(peerId: string, producerId: string, _caps: SfuParams) {
    const producer = this.producers.get(producerId);
    if (!producer) return null;
    const id = this.next('c');
    this.consumers.set(id, { id, peerId, producerId, paused: true, layer: null });
    this.calls.push(`consume ${peerId} ${producerId}`);
    return { id, producerId, kind: producer.kind };
  }

  async setConsumerPaused(consumerId: string, paused: boolean) {
    const c = this.consumers.get(consumerId);
    if (c) c.paused = paused;
    this.calls.push(`setConsumerPaused ${consumerId} ${paused}`);
  }

  async setConsumerLayer(consumerId: string, layer: 0 | 1 | 2) {
    const c = this.consumers.get(consumerId);
    if (c) c.layer = layer;
    this.calls.push(`setConsumerLayer ${consumerId} ${layer}`);
  }

  async closePeer(peerId: string) {
    this.calls.push(`closePeer ${peerId}`);
    for (const p of [...this.producers.values()]) if (p.peerId === peerId) this.dropProducer(p.id);
    for (const c of [...this.consumers.values()])
      if (c.peerId === peerId) this.consumers.delete(c.id);
    for (const [id, t] of [...this.transports]) if (t.peerId === peerId) this.transports.delete(id);
  }

  onDominantSpeaker(cb: (peerId: string | null) => void) {
    this.speaker.push(cb);
  }

  onConsumerClosed(cb: (peerId: string, consumerId: string) => void) {
    this.consumerClosed.push(cb);
  }

  async close() {
    this.closed = true;
    this.calls.push('close');
  }

  emitDominantSpeaker(peerId: string | null): void {
    for (const cb of this.speaker) cb(peerId);
  }

  private dropProducer(producerId: string): void {
    this.producers.delete(producerId);
    for (const c of [...this.consumers.values()]) {
      if (c.producerId !== producerId) continue;
      this.consumers.delete(c.id);
      for (const cb of this.consumerClosed) cb(c.peerId, c.id);
    }
  }
}

export class FakeSfu implements Sfu {
  readonly rooms = new Map<string, FakeSfuRoom>();
  alive = true;
  private lost: Array<(roomId: string) => void> = [];

  async openRoom(roomId: string) {
    const room = this.rooms.get(roomId) ?? new FakeSfuRoom(roomId);
    this.rooms.set(roomId, room);
    return room;
  }

  onRoomLost(cb: (roomId: string) => void) {
    this.lost.push(cb);
  }

  async stats(): Promise<SfuStats> {
    return { workers: this.alive ? 1 : 0, rooms: this.rooms.size, egressBytes: 0, cpuMicros: 0 };
  }

  ready() {
    return this.alive;
  }

  async close() {
    this.alive = false;
  }

  loseRoom(roomId: string): void {
    this.rooms.delete(roomId);
    for (const cb of this.lost) cb(roomId);
  }
}

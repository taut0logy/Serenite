import { jetstream, jetstreamManager, JetStreamApiError } from '@nats-io/jetstream';
import type { NatsConnection } from '@nats-io/transport-node';
import type { DlqMessage, DlqPort } from '../application/dlq-ports.js';

const SCAN = 500;

export async function createDlqReader(nc: NatsConnection): Promise<DlqPort> {
  const jsm = await jetstreamManager(nc);
  const js = jetstream(nc);
  const read = async (seq: number): Promise<DlqMessage | null> => {
    const m = await jsm.streams.getMessage('DLQ', { seq });
    if (!m?.subject.startsWith('dlq.')) return null;
    const attempts = Number(m.header?.get('Serenite-Dlq-Attempts'));
    return {
      seq: m.seq,
      durable: m.subject.slice(4),
      originalSubject: m.header?.get('Serenite-Dlq-Subject') || null,
      reason: m.header?.get('Serenite-Dlq-Reason') || 'unknown',
      attempts: Number.isInteger(attempts) && attempts > 0 ? attempts : null,
      time: m.time,
      data: m.data,
    };
  };
  return {
    get: read,
    async list(after, limit) {
      const { state } = await jsm.streams.info('DLQ');
      const messages: DlqMessage[] = [];
      const end = Math.min(state.last_seq, Math.max(after, state.first_seq - 1) + SCAN);
      let seq = Math.max(after + 1, state.first_seq);
      for (; seq <= end && messages.length < limit; seq++) {
        const m = await read(seq);
        if (m) messages.push(m);
      }
      return { messages, next: seq - 1 < state.last_seq ? seq - 1 : null };
    },
    async republish({ subject, id, data }) {
      const ack = await js.publish(subject, data, { msgID: id });
      return !ack.duplicate;
    },
    async remove(seq) {
      await jsm.streams.deleteMessage('DLQ', seq).catch((err: unknown) => {
        if (!(err instanceof JetStreamApiError) || err.apiError().err_code !== 10037) throw err;
      });
    },
  };
}

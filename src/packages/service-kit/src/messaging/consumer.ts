import type { JetStreamClient, JsMsg } from '@nats-io/jetstream';
import { headers } from '@nats-io/transport-node';
import type { EventDef, EventEnvelope } from '@serenite/contracts';
import type pino from 'pino';
import type { SqlDb, SqlTx } from './sql.js';

export async function startConsumer<T>(opts: {
  js: JetStreamClient;
  db: SqlDb;
  stream: string;
  durable: string;
  def: EventDef<T>;
  handler: (event: EventEnvelope<T>, tx: SqlTx) => Promise<void>;
  log: pino.Logger;
}): Promise<{ stop(): Promise<void> }> {
  const { js, db, stream, durable, def, handler, log } = opts;
  const consumer = await js.consumers.get(stream, durable).catch((err: unknown) => {
    throw new Error(`consumer ${durable} not found on stream ${stream}`, { cause: err });
  });
  const maxDeliver = (await consumer.info()).config.max_deliver ?? 5;

  const deadLetter = async (msg: JsMsg, reason: string, detail: string): Promise<void> => {
    const h = headers();
    h.set('Serenite-Dlq-Reason', reason);
    h.set('Serenite-Dlq-Detail', detail.replace(/\s+/g, ' ').slice(0, 500));
    h.set('Serenite-Dlq-Subject', msg.subject);
    await js.publish(`dlq.${durable}`, msg.data, { headers: h });
    msg.term(reason);
  };

  const parse = (msg: JsMsg): EventEnvelope<T> | string => {
    let raw: unknown;
    try {
      raw = msg.json();
    } catch {
      return 'invalid json';
    }
    const r = def.envelope.safeParse(raw);
    if (!r.success) return r.error.message;
    // Subject and source must agree with the delivered subject, or the event is forged.
    if (r.data.type !== msg.subject || r.data.source !== msg.subject.split('.')[0]) {
      return 'type or source does not match subject';
    }
    return r.data;
  };

  const handle = async (msg: JsMsg): Promise<void> => {
    const event = parse(msg);
    if (typeof event === 'string') return deadLetter(msg, 'schema', event);
    try {
      await db.$transaction(async (tx) => {
        const rows = await tx.$queryRawUnsafe<unknown[]>(
          'insert into processed_event (event_id, consumer) values ($1::uuid, $2) on conflict do nothing returning event_id',
          event.id,
          durable,
        );
        if (rows.length > 0) await handler(event, tx);
      });
      msg.ack();
    } catch (err) {
      log.error({ err, id: event.id, durable }, 'event handler failed');
      if (msg.info.deliveryCount >= maxDeliver) {
        await deadLetter(msg, 'handler', err instanceof Error ? err.message : String(err));
      } else {
        msg.nak();
      }
    }
  };

  const messages = await consumer.consume();
  const loop = (async () => {
    try {
      for await (const msg of messages) {
        try {
          await handle(msg);
        } catch (err) {
          log.error({ err, durable }, 'consumer message failed');
          msg.nak();
        }
      }
    } catch (err) {
      log.error({ err, durable }, 'consumer loop ended');
    }
  })();

  return {
    async stop() {
      await messages.close();
      await loop;
    },
  };
}

import type { JetStreamClient, JsMsg } from '@nats-io/jetstream';
import { headers } from '@nats-io/transport-node';
import type { EventDef, EventEnvelope } from '@serenite/contracts';
import type pino from 'pino';
import type { ReadinessCheck } from '../server.js';
import type { SqlTx } from './sql.js';
import { runWithTraceparent } from '../telemetry.js';

// Tx is the db's transaction client (e.g. Prisma's), handed to the handler as is.
export async function startConsumer<T, Tx extends SqlTx = SqlTx>(opts: {
  js: JetStreamClient;
  db: { $transaction<R>(fn: (tx: Tx) => Promise<R>, options?: { timeout?: number }): Promise<R> };
  stream: string;
  durable: string;
  def: EventDef<T>;
  handler: (event: EventEnvelope<T>, tx: Tx) => Promise<void>;
  log: pino.Logger;
  // For handlers that do their work in their own transactions.
  timeoutMs?: number;
}): Promise<{ stop(): Promise<void>; ready: ReadinessCheck }> {
  const { js, db, stream, durable, def, handler, log, timeoutMs } = opts;
  const consumer = await js.consumers.get(stream, durable).catch((err: unknown) => {
    throw new Error(`consumer ${durable} not found on stream ${stream}`, { cause: err });
  });
  const { config } = await consumer.info();
  if (config.filter_subject !== def.type) {
    throw new Error(`consumer ${durable} filters ${config.filter_subject} but handles ${def.type}`);
  }
  const maxDeliver = config.max_deliver ?? 5;
  const backoffMs = (config.backoff ?? []).map((ns) => ns / 1_000_000);
  // The server forces ack_wait to backoff[0], so signal progress well inside it.
  const keepAliveMs = Math.max(10, (config.ack_wait ?? 30_000_000_000) / 2_000_000);
  let stopped = false;
  let alive = true;

  const deadLetter = async (msg: JsMsg, reason: string, detail: string): Promise<void> => {
    const h = headers();
    h.set('Serenite-Dlq-Reason', reason);
    h.set('Serenite-Dlq-Detail', detail.replace(/\s+/g, ' ').slice(0, 500));
    h.set('Serenite-Dlq-Subject', msg.subject);
    const msgID = `${durable}-${msg.info.streamSequence}`;
    // A dead letter must never be lost: retry until stored, keeping the message alive.
    for (let delay = 100; !stopped; delay = Math.min(delay * 2, 5000)) {
      try {
        await js.publish(`dlq.${durable}`, msg.data, { headers: h, msgID });
        msg.term(reason);
        return;
      } catch (err) {
        log.error({ err, durable }, 'dlq publish failed, retrying');
        await new Promise((r) => setTimeout(r, delay));
      }
    }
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
      await runWithTraceparent(event.traceparent, () =>
        db.$transaction(
          async (tx) => {
            const rows = await tx.$queryRawUnsafe<unknown[]>(
              'insert into kit.processed_event (event_id, consumer) values ($1::uuid, $2) on conflict do nothing returning event_id',
              event.id,
              durable,
            );
            if (rows.length > 0) await handler(event, tx);
          },
          timeoutMs === undefined ? undefined : { timeout: timeoutMs },
        ),
      );
      msg.ack();
    } catch (err) {
      log.error({ err, id: event.id, durable }, 'event handler failed');
      if (msg.info.deliveryCount >= maxDeliver) {
        await deadLetter(msg, 'handler', err instanceof Error ? err.message : String(err));
      } else {
        // The server redelivers a plain nak at once, ignoring the consumer backoff.
        msg.nak(backoffMs[Math.min(msg.info.deliveryCount, backoffMs.length) - 1]);
      }
    }
  };

  const guarded = async (msg: JsMsg): Promise<void> => {
    const timer = setInterval(() => msg.working(), keepAliveMs);
    try {
      await handle(msg);
    } finally {
      clearInterval(timer);
    }
  };

  const messages = await consumer.consume({ max_messages: 1 });
  const loop = (async () => {
    try {
      for await (const msg of messages) {
        try {
          await guarded(msg);
        } catch (err) {
          log.error({ err, durable }, 'consumer message failed');
          msg.nak();
        }
      }
    } catch (err) {
      log.error({ err, durable }, 'consumer loop ended');
    }
    alive = false;
    if (!stopped) log.error({ durable }, 'consumer loop exited');
  })();

  return {
    ready: () => Promise.resolve(alive),
    async stop() {
      stopped = true;
      await messages.close();
      await loop;
    },
  };
}

import type { JetStreamClient } from '@nats-io/jetstream';
import { buildEnvelope, type EventDef, type EventEnvelope } from '@serenite/contracts';
import type pino from 'pino';
import type { SqlDb, SqlTx } from './sql.js';
import { currentTraceparent } from '../telemetry.js';

export async function enqueue<T>(
  tx: SqlTx,
  def: EventDef<T>,
  args: { subject: string; aggregateVersion: number; data: T },
): Promise<EventEnvelope<T>> {
  const traceparent = currentTraceparent();
  const envelope = buildEnvelope(def, args);
  if (traceparent) envelope.traceparent = traceparent;
  await tx.$executeRawUnsafe(
    'insert into kit.outbox_event (id, type, subject, envelope) values ($1::uuid, $2, $3, $4::jsonb)',
    envelope.id,
    envelope.type,
    envelope.subject,
    JSON.stringify(envelope),
  );
  return envelope;
}

interface Row {
  id: string;
  type: string;
  envelope: unknown;
}

const encoder = new TextEncoder();

export function startOutboxRelay(opts: {
  db: SqlDb;
  js: JetStreamClient;
  log: pino.Logger;
  batchSize?: number;
  pollMs?: number;
}): { stop(): Promise<void> } {
  const { db, js, log, batchSize = 100, pollMs = 1000 } = opts;
  let stopped = false;
  let wake: (() => void) | undefined;

  const cycle = (): Promise<number> =>
    db.$transaction(async (tx) => {
      const rows = await tx.$queryRawUnsafe<Row[]>(
        'select id, type, envelope from kit.outbox_event where published_at is null order by created_at, id limit $1 for update skip locked',
        batchSize,
      );
      let published = 0;
      for (const row of rows) {
        try {
          await js.publish(row.type, encoder.encode(JSON.stringify(row.envelope)), {
            msgID: row.id,
          });
        } catch (err) {
          // Rows already published in this batch are still marked; the rest retry next cycle.
          log.error({ err, id: row.id }, 'outbox publish failed');
          break;
        }
        await tx.$executeRawUnsafe(
          'update kit.outbox_event set published_at = now() where id = $1::uuid',
          row.id,
        );
        published++;
      }
      return published;
    });

  const loop = (async () => {
    while (!stopped) {
      let n = 0;
      try {
        n = await cycle();
      } catch (err) {
        log.error({ err }, 'outbox cycle failed');
      }
      // A full batch means more rows may be waiting; skip the sleep.
      if (n < batchSize && !stopped) {
        await new Promise<void>((resolve) => {
          wake = resolve;
          setTimeout(resolve, pollMs).unref();
        });
      }
    }
  })();

  return {
    async stop() {
      stopped = true;
      wake?.();
      await loop;
    },
  };
}

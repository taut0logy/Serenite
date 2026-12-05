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

  // Only a subject's oldest pending row is claimable, so replicas keep per-subject order.
  // One transaction per row, so a slow publish never holds a long transaction over the batch.
  const publishNext = (): Promise<boolean> =>
    db.$transaction(
      async (tx) => {
        const [row] = await tx.$queryRawUnsafe<Row[]>(
          `select id, type, envelope from kit.outbox_event o where published_at is null
           and not exists (select 1 from kit.outbox_event p where p.subject = o.subject
             and p.published_at is null and (p.created_at, p.id) < (o.created_at, o.id))
           order by created_at, id limit 1 for update skip locked`,
        );
        if (!row) return false;
        try {
          await js.publish(row.type, encoder.encode(JSON.stringify(row.envelope)), {
            msgID: row.id,
          });
        } catch (err) {
          log.error({ err, id: row.id }, 'outbox publish failed');
          return false;
        }
        await tx.$executeRawUnsafe(
          'update kit.outbox_event set published_at = now() where id = $1::uuid',
          row.id,
        );
        return true;
      },
      { timeout: 30_000 },
    );

  const cycle = async (): Promise<number> => {
    let published = 0;
    while (published < batchSize && !stopped && (await publishNext())) published++;
    return published;
  };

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

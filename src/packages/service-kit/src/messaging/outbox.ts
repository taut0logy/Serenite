import type { JetStreamClient } from '@nats-io/jetstream';
import { buildEnvelope, type EventDef, type EventEnvelope } from '@serenite/contracts';
import type pino from 'pino';
import type { SqlDb, SqlTx } from './sql.js';
import { observeOutbox } from '../metrics.js';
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
  observeOutbox(db);
  let stopped = false;
  let wake: (() => void) | undefined;

  // Only a subject's oldest pending row is claimable, so replicas keep per-subject order;
  // a row that fails waits out a backoff, so it holds up its own subject and nothing else.
  const publishNext = (): Promise<boolean> =>
    db.$transaction(
      async (tx) => {
        const [row] = await tx.$queryRawUnsafe<Row[]>(
          `select id, type, envelope from kit.outbox_event o where published_at is null
           and (o.retry_at is null or o.retry_at <= now())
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
          log.error({ err, id: row.id, type: row.type }, 'outbox publish failed');
          await tx.$executeRawUnsafe(
            `update kit.outbox_event set attempts = attempts + 1,
               retry_at = now() + least(interval '1 second' * power(2, attempts), interval '60 seconds')
             where id = $1::uuid`,
            row.id,
          );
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

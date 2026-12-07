import type { JetStreamClient } from '@nats-io/jetstream';
import { SERVICE_POLICY, type EventDef, type EventEnvelope } from '@serenite/contracts';
import { startConsumer } from '@serenite/service-kit';
import type pino from 'pino';
import type { Db, Tx } from './prisma.js';

export interface ConsumerRow {
  policyDurable: string;
  def: EventDef<never>;
  handle: (event: EventEnvelope<never>, tx: Tx) => Promise<void>;
}

export const consumerRow = <T>(
  policyDurable: string,
  def: EventDef<T>,
  handle: (event: EventEnvelope<T>, tx: Tx) => Promise<void>,
): ConsumerRow => ({ policyDurable, def, handle }) as unknown as ConsumerRow;

export async function startConsumers(
  opts: { js: JetStreamClient; db: Db; log: pino.Logger; durable?: (policy: string) => string },
  rows: ConsumerRow[],
): Promise<{ stop(): Promise<void>; ready(): Promise<boolean> }> {
  const running = await Promise.all(
    rows.map((row) => {
      const policy = SERVICE_POLICY.notify.consume.find((c) => c.durable === row.policyDurable);
      if (!policy) throw new Error(`SERVICE_POLICY has no notify durable ${row.policyDurable}`);
      return startConsumer<never, Tx>({
        js: opts.js,
        db: opts.db,
        log: opts.log,
        stream: policy.stream,
        durable: opts.durable?.(policy.durable) ?? policy.durable,
        def: row.def,
        handler: row.handle,
      });
    }),
  );
  return {
    ready: async () => (await Promise.all(running.map((c) => c.ready()))).every(Boolean),
    stop: async () => void (await Promise.all(running.map((c) => c.stop()))),
  };
}

import { enqueue } from '@serenite/service-kit';
import type { PendingEvent } from '../application/ports.js';
import type { Tx } from './prisma.js';

export async function emitAll(tx: Tx, subject: string, events: PendingEvent[]): Promise<void> {
  for (const { def, data } of events) {
    await enqueue(tx, def, { subject, aggregateVersion: Date.now(), data });
  }
}

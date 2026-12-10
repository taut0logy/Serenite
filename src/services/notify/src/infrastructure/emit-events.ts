import { enqueue } from '@serenite/service-kit';
import type { PendingEvent } from '../application/ports.js';
import type { Tx } from './prisma.js';

export async function emitEvents(tx: Tx, events: PendingEvent[]): Promise<void> {
  for (const { def, data } of events) {
    const { targetId } = data as { targetId: string };
    await enqueue(tx, def, { subject: targetId, aggregateVersion: Date.now(), data });
  }
}

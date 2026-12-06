import { enqueue } from '@serenite/service-kit';
import type { Schedule } from '../domain/recurrence.js';
import type { Occurrence, PendingEvent } from '../application/ports.js';
import { occurrenceCancelled, occurrenceScheduled } from '../application/occurrence-events.js';
import { Prisma, type Occurrence as Row } from '../generated/prisma/client.js';
import type { Tx } from './prisma.js';

export const scheduleJson = (s: Schedule | null) =>
  (s as Prisma.InputJsonObject | null) ?? Prisma.DbNull;

export const toOccurrence = (r: Row): Occurrence => ({
  id: r.id,
  groupId: r.groupId,
  ruleVersion: r.ruleVersion,
  slotAt: r.slotAt,
  startsAt: r.startsAt,
  endsAt: r.endsAt,
  status: r.status,
  version: r.version,
  liveAt: r.liveAt,
  endedAt: r.endedAt,
  endReason: r.endReason,
});

export const emit = async (
  tx: Tx,
  rows: Occurrence[],
  event: (o: Occurrence) => PendingEvent,
): Promise<void> => {
  for (const o of rows) {
    const { def, data } = event(o);
    await enqueue(tx, def, { subject: o.id, aggregateVersion: o.version, data });
  }
};

export async function insertRows(tx: Tx, rows: Occurrence[]): Promise<void> {
  const created = await tx.occurrence.createManyAndReturn({ data: rows, skipDuplicates: true });
  await emit(tx, created.map(toOccurrence), occurrenceScheduled);
}

// Cancels sessions that have not started and sit at or after `from`; moved ones count by either time.
export async function cancelUnstarted(
  tx: Tx,
  groupId: string,
  now: Date,
  from: Date = now,
): Promise<void> {
  const rows = await tx.occurrence.updateManyAndReturn({
    where: {
      groupId,
      status: 'scheduled',
      startsAt: { gt: now },
      OR: [{ slotAt: { gte: from } }, { startsAt: { gte: from } }],
    },
    data: { status: 'cancelled', version: { increment: 1 } },
  });
  await emit(tx, rows.map(toOccurrence), occurrenceCancelled);
}

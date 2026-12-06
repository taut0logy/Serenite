import { enqueue } from '@serenite/service-kit';
import { MeetingEnded, MeetingStarted } from '@serenite/contracts';
import type { Meeting as Row } from '../generated/prisma/client.js';
import type { MeetEvent, Meeting, MeetingStore } from '../application/ports.js';
import { inTx, type Db, type Tx } from './prisma.js';

const view = (r: Row): Meeting => ({
  occurrenceId: r.occurrenceId,
  groupId: r.groupId,
  startsAt: r.startsAt,
  endsAt: r.endsAt,
  hosted: r.hosted,
  startedAt: r.startedAt,
  endedAt: r.endedAt,
  endReason: r.endReason,
  version: r.version,
});

export async function enqueueAll(tx: Tx, events: MeetEvent[]): Promise<void> {
  for (const e of events) {
    await enqueue(tx, e.def, {
      subject: e.subject,
      aggregateVersion: e.aggregateVersion,
      data: e.data as never,
    });
  }
}

export const createMeetingStore = (db: Db | Tx): MeetingStore => ({
  async ensure(a) {
    await db.meeting.createMany({
      data: [
        {
          occurrenceId: a.occurrenceId,
          groupId: a.groupId,
          startsAt: a.starts,
          endsAt: a.ends,
          hosted: a.hosted,
        },
      ],
      skipDuplicates: true,
    });
    await db.meeting.updateMany({
      where: { occurrenceId: a.occurrenceId, startedAt: null },
      data: { hosted: a.hosted, endsAt: a.ends },
    });
    return view(await db.meeting.findUniqueOrThrow({ where: { occurrenceId: a.occurrenceId } }));
  },
  async get(occurrenceId) {
    const row = await db.meeting.findUnique({ where: { occurrenceId } });
    return row && view(row);
  },
  markStarted: (occurrenceId, at, events) =>
    inTx(db, async (tx) => {
      const { count } = await tx.meeting.updateMany({
        where: { occurrenceId, startedAt: null },
        data: { startedAt: at, version: { increment: 1 } },
      });
      if (count === 0) return;
      const m = await tx.meeting.findUniqueOrThrow({ where: { occurrenceId } });
      await enqueue(tx, MeetingStarted, {
        subject: occurrenceId,
        aggregateVersion: m.version,
        data: { occurrenceId, groupId: m.groupId, startedAt: at.toISOString() },
      });
      await enqueueAll(tx, events);
    }),
  markEnded: (occurrenceId, at, reason, events) =>
    inTx(db, async (tx) => {
      const { count } = await tx.meeting.updateMany({
        where: { occurrenceId, endedAt: null },
        data: { endedAt: at, endReason: reason, version: { increment: 1 } },
      });
      if (count === 0) return;
      const m = await tx.meeting.findUniqueOrThrow({ where: { occurrenceId } });
      await enqueue(tx, MeetingEnded, {
        subject: occurrenceId,
        aggregateVersion: m.version,
        data: { occurrenceId, groupId: m.groupId, endedAt: at.toISOString(), reason },
      });
      await enqueueAll(tx, events);
    }),
  async due(now) {
    const rows = await db.meeting.findMany({
      where: { endsAt: { lte: now }, endedAt: null },
      orderBy: { endsAt: 'asc' },
    });
    return rows.map(view);
  },
});

import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { newEventId } from '@serenite/contracts';
import { assignFacilitator } from './application/assign-facilitator.js';
import { createGroup } from './application/create-group.js';
import { editSchedule } from './application/edit-schedule.js';
import { localDate, weekdayOf } from './domain/zoned-time.js';
import { createOccurrenceStore } from './infrastructure/prisma-occurrence-store.js';
import { createPrisma } from './infrastructure/prisma.js';
import { createGroupStore } from './infrastructure/prisma-group-store.js';
import { createMembershipStore } from './infrastructure/prisma-membership-store.js';
import { createUserDirectory } from './infrastructure/prisma-user-directory.js';
import { requiredEnv } from './infrastructure/required-env.js';

const NAME = 'Open demo circle';
const db = createPrisma(requiredEnv(process.env, 'DATABASE_URL'));
const deps = {
  groups: createGroupStore(db),
  directory: createUserDirectory(db),
  memberships: createMembershipStore(db),
  occurrences: createOccurrenceStore(db),
  clock: () => new Date(),
  newId: newEventId,
};

// The account reaches this service through an event, a moment after it is made.
async function demoFacilitator(): Promise<string> {
  for (let i = 0; i < 60; i++) {
    const found = (await deps.directory.facilitators()).find((f) => f.name === 'Demo Facilitator');
    if (found) return found.userId;
    await sleep(1000);
  }
  throw new Error('no demo facilitator: run the demo accounts first');
}

try {
  const userId = await demoFacilitator();
  const where = { name: NAME, status: 'active' as const };
  const id =
    (await db.supportGroup.findFirst({ where }))?.id ??
    (
      await createGroup(deps, {
        name: NAME,
        description:
          'A group for trying the platform. Its session is open whenever the demo starts.',
        tags: ['demo'],
        seed: { depression: 0, anxiety: 0, trauma: 0, sleep: 0, social: 0, selfWorth: 0 },
        minBand: 'MINIMAL',
        maxBand: 'SEVERE',
        capacity: 12,
        schedule: null,
      })
    ).id;
  const vacant = await db.supportGroup.findMany({
    where: { status: 'active', facilitatorId: null },
    select: { id: true },
  });
  for (const group of vacant) await assignFacilitator(deps, group.id, userId);
  const soon = (minutes: number) => new Date(Date.now() + minutes * 60_000);
  const open = await db.occurrence.count({
    where: {
      groupId: id,
      status: 'scheduled',
      startsAt: { lte: soon(10) },
      endsAt: { gt: soon(30) },
    },
  });
  if (!open) {
    const start = soon(2);
    const anchorDate = localDate(start, 'UTC');
    await editSchedule(
      deps,
      { userId, roles: ['facilitator'] },
      id,
      {
        cadence: 'weekly',
        weekday: weekdayOf(anchorDate),
        time: start.toISOString().slice(11, 16),
        durationMinutes: 180,
        timezone: 'UTC',
        anchorDate,
      },
      'now',
      randomUUID(),
    );
  }
  process.stdout.write(`${id}\n`);
} finally {
  await db.$disconnect();
}

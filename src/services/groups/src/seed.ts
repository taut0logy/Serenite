import { GROUP_SEEDS } from '@serenite/assessment-banks';
import { newEventId } from '@serenite/contracts';
import { ensureKitSchema } from '@serenite/service-kit';
import { createOccurrenceStore } from './infrastructure/prisma-occurrence-store.js';
import { addDays, localDate, weekdayOf } from './domain/zoned-time.js';
import { createGroup } from './application/create-group.js';
import { createPrisma } from './infrastructure/prisma.js';
import { createGroupStore } from './infrastructure/prisma-group-store.js';
import { createMembershipStore } from './infrastructure/prisma-membership-store.js';
import { createUserDirectory } from './infrastructure/prisma-user-directory.js';
import { requiredEnv } from './infrastructure/required-env.js';

const db = createPrisma(requiredEnv(process.env, 'DATABASE_URL'));
await ensureKitSchema(db);
if ((await db.supportGroup.count()) === 0) {
  const deps = {
    groups: createGroupStore(db),
    directory: createUserDirectory(db),
    memberships: createMembershipStore(db),
    occurrences: createOccurrenceStore(db),
    clock: () => new Date(),
    newId: newEventId,
  };
  const timezone = 'Asia/Dhaka';
  const today = localDate(deps.clock(), timezone);
  for (const g of GROUP_SEEDS) {
    const { name, description, tags, seed, minBand, maxBand, capacity } = g;
    await createGroup(deps, {
      name,
      description,
      tags,
      seed,
      minBand,
      maxBand,
      capacity,
      schedule: {
        cadence: g.cadence,
        weekday: g.weekday,
        time: g.time,
        durationMinutes: 60,
        timezone,
        anchorDate: addDays(today, (g.weekday - weekdayOf(today) + 7) % 7),
      },
    });
  }
}
await db.$disconnect();

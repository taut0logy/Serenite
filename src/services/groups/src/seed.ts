import { GROUP_SEEDS } from '@serenite/assessment-banks';
import { newEventId } from '@serenite/contracts';
import { ensureKitSchema } from '@serenite/service-kit';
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
    clock: () => new Date(),
    newId: newEventId,
  };
  for (const { name, description, tags, seed, minBand, maxBand, capacity } of GROUP_SEEDS) {
    await createGroup(deps, {
      name,
      description,
      tags,
      seed,
      minBand,
      maxBand,
      capacity,
      schedule: null,
    });
  }
}
await db.$disconnect();

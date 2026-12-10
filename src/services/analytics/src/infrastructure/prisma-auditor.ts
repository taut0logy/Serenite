import { enqueue } from '@serenite/service-kit';
import type { Auditor } from '../application/dlq-ports.js';
import type { Db } from './prisma.js';

export const createAuditor = (db: Db): Auditor => ({
  run: (event, work) =>
    db.$transaction(
      async (tx) => {
        const { def, ...args } = event;
        await enqueue(tx, def, args);
        return work();
      },
      { timeout: 15_000 },
    ),
});

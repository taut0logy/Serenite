import type pino from 'pino';
import type { Db } from './prisma.js';

export async function ensureReaderGrants(db: Db, log: pino.Logger): Promise<void> {
  const role = await db.$queryRawUnsafe<unknown[]>(
    "select 1 from pg_roles where rolname = 'analytics_reader'",
  );
  if (role.length === 0) {
    log.warn('analytics_reader role is missing; report grants skipped');
    return;
  }
  await db.$executeRawUnsafe('grant usage on schema report to analytics_reader');
  await db.$executeRawUnsafe('grant select on all tables in schema report to analytics_reader');
}

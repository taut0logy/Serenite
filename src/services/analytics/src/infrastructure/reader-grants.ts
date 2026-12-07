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
  await db.$executeRawUnsafe('revoke create on schema public from analytics_reader');
  await db.$executeRawUnsafe(
    "do $$ begin execute format('revoke temp on database %I from analytics_reader', current_database()); end $$",
  );
  try {
    await db.$executeRawUnsafe(
      'alter role analytics_reader set default_transaction_read_only = on',
    );
    await db.$executeRawUnsafe("alter role analytics_reader set statement_timeout = '30s'");
  } catch {
    log.warn('analytics_reader role settings not applied; 02-readers.sh sets them');
  }
}

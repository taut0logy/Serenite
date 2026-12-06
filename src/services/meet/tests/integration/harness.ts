import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { ensureKitSchema } from '@serenite/service-kit';
import pg from 'pg';
import { createPrisma } from '../../src/infrastructure/prisma.js';

process.loadEnvFile(
  fileURLToPath(new URL('../../../../../infra/compose/.env.dev', import.meta.url)),
);
const worktreeTag = createHash('sha1')
  .update(fileURLToPath(import.meta.url))
  .digest('hex')
  .slice(0, 6);
const env = (key: string): string => process.env[key] ?? '';
const server = `postgres://postgres:${env('POSTGRES_PASSWORD')}@${env('PG_HOST')}:5432`;

async function asSuperuser(db: string, ...sql: string[]): Promise<void> {
  const client = new pg.Client({ connectionString: `${server}/${db}` });
  await client.connect();
  for (const q of sql) await client.query(q);
  await client.end();
}

export async function startMeetDb(name: string) {
  const dbName = `${name}_${worktreeTag}`;
  await asSuperuser(
    'postgres',
    `drop database if exists ${dbName} with (force)`,
    `create database ${dbName}`,
  );
  const url = `${server}/${dbName}`;
  execFileSync(
    process.execPath,
    [fileURLToPath(import.meta.resolve('prisma/build/index.js')), 'migrate', 'deploy'],
    {
      cwd: fileURLToPath(new URL('../..', import.meta.url)),
      env: { ...process.env, DATABASE_URL: url },
      stdio: 'pipe',
    },
  );
  const db = createPrisma(url);
  await ensureKitSchema(db);
  const events = (subject: string) =>
    db.$queryRawUnsafe<Array<{ type: string; version: number; data: Record<string, unknown> }>>(
      `select type, (envelope->>'aggregateVersion')::float8 as version, envelope->'data' as data
       from kit.outbox_event where subject = $1 order by created_at, id`,
      subject,
    );
  return {
    db,
    url,
    events,
    stop: async () => {
      await db.$disconnect();
      await asSuperuser('postgres', `drop database if exists ${dbName} with (force)`);
    },
  };
}

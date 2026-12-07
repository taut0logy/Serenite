import pino from 'pino';
import { createLogger } from '@serenite/service-kit';
import { runExport } from './export-run.js';
import { createPrisma } from './infrastructure/prisma.js';

const url = process.env['DATABASE_URL'];
if (!url) {
  process.stderr.write('DATABASE_URL is required\n');
  process.exit(2);
}
const db = createPrisma(url);
try {
  process.exitCode = await runExport(process.argv.slice(2), db, {
    write: (line) => process.stdout.write(`${line}\n`),
    err: (line) => process.stderr.write(`${line}\n`),
    log: createLogger({ service: 'analytics-export', destination: pino.destination(2) }),
  });
} finally {
  await db.$disconnect();
}

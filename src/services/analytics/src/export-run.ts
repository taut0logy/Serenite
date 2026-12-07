import { createHmac, randomBytes } from 'node:crypto';
import type pino from 'pino';
import { ExportError, exportResearch } from './application/export-research.js';
import { addDays } from './domain/days.js';
import { createExportReader } from './infrastructure/prisma-export-reader.js';
import type { Db } from './infrastructure/prisma.js';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_YEARS = 3;

const valid = (d: string | undefined): d is string =>
  d !== undefined && DAY.test(d) && addDays(d, 0) === d;

const plusYears = (day: string, n: number): string => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() + n);
  return d.toISOString().slice(0, 10);
};

export function parseRange(argv: string[]): { from: string; to: string } | null {
  const flag = (name: string): string | undefined => {
    const i = argv.indexOf(name);
    return i < 0 ? undefined : argv[i + 1];
  };
  const from = flag('--from');
  const to = flag('--to');
  if (!valid(from) || !valid(to) || from > to || to > plusYears(from, MAX_YEARS)) return null;
  return { from, to };
}

export async function runExport(
  argv: string[],
  db: Db,
  io: { write(line: string): void; err(line: string): void; log: pino.Logger },
): Promise<0 | 2 | 3> {
  const range = parseRange(argv);
  if (!range) {
    io.err('usage: export --from YYYY-MM-DD --to YYYY-MM-DD (at most 3 years)');
    return 2;
  }
  try {
    const { members } = await exportResearch(
      {
        reader: createExportReader(db),
        randomKey: () => randomBytes(32),
        hmac: (key, text) => createHmac('sha256', key).update(text).digest('base64url'),
        write: (line) => io.write(line),
        clock: () => new Date(),
      },
      range,
    );
    io.log.info({ ...range, members }, 'research export written');
    return 0;
  } catch (err) {
    if (!(err instanceof ExportError)) throw err;
    io.err(err.code);
    return 3;
  }
}

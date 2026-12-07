import { MIN_CELL } from '../domain/suppression.js';
import { utcDay } from '../domain/days.js';
import { toExportMember, type ExportHeader, type ExportMember } from '../domain/export-shape.js';
import type { ExportReader } from './ports.js';

export class ExportError extends Error {
  constructor(readonly code: 'export.too_small') {
    super(code);
  }
}

export interface ExportDeps {
  reader: ExportReader;
  randomKey(): Buffer;
  hmac(key: Buffer, text: string): string;
  write(line: string): void;
  clock(): Date;
}

export async function exportResearch(
  deps: ExportDeps,
  range: { from: string; to: string },
): Promise<{ members: number }> {
  const key = deps.randomKey();
  const ref = (kind: 'member' | 'group', id: string): string => deps.hmac(key, `${kind}:${id}`);
  const members: ExportMember[] = [];
  for await (const facts of deps.reader.consenting(range.from, range.to)) {
    members.push(toExportMember(facts, ref));
  }
  if (members.length < MIN_CELL) throw new ExportError('export.too_small');
  const header: ExportHeader = {
    kind: 'header',
    ...range,
    generatedAt: utcDay(deps.clock().toISOString()),
    members: members.length,
    minCell: MIN_CELL,
  };
  deps.write(JSON.stringify(header));
  members.sort((a, b) => (a.id < b.id ? -1 : 1));
  for (const m of members) deps.write(JSON.stringify(m));
  await deps.reader.log({ ...range, members: members.length });
  return { members: members.length };
}

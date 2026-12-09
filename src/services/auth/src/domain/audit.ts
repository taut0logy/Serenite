import { z } from 'zod';

export const AUDIT_PAGE = 50;
export const AUDIT_CSV_MAX = 10_000;
export const AUDIT_RETENTION_DAYS = 730;

export const auditEntrySchema = z.object({
  id: z.string().min(1),
  at: z.iso.datetime(),
  actorId: z.string().min(1),
  actorRole: z.string().min(1),
  action: z.string().min(1),
  targetType: z.string().min(1),
  targetId: z.string().min(1),
  service: z.string().min(1),
  reason: z.string().max(500).optional(),
  requestId: z.string().min(1),
});
export type AuditEntry = z.infer<typeof auditEntrySchema>;

const text = z.string().min(1).max(200);
export const auditFilterSchema = z.object({
  actor: text.optional(),
  target: text.optional(),
  action: text.optional(),
  service: text.optional(),
  from: z.iso.datetime({ offset: true }).optional(),
  to: z.iso.datetime({ offset: true }).optional(),
});
export type AuditFilter = z.infer<typeof auditFilterSchema>;

export const auditQuerySchema = auditFilterSchema.extend({
  cursor: z.string().max(300).optional(),
});

export const auditPageSchema = z.object({
  items: z.array(auditEntrySchema),
  next: z.string().optional(),
});

export interface AuditCursor {
  at: string;
  id: string;
}

export const encodeCursor = (c: AuditCursor): string =>
  Buffer.from(`${c.at}|${c.id}`).toString('base64url');

export function decodeCursor(raw: string): AuditCursor | null {
  const [at, id, extra] = Buffer.from(raw, 'base64url').toString().split('|');
  if (!at || !id || extra !== undefined || !z.iso.datetime().safeParse(at).success) return null;
  return { at, id };
}

const COLUMNS = [
  'id',
  'at',
  'actorId',
  'actorRole',
  'action',
  'targetType',
  'targetId',
  'service',
  'reason',
  'requestId',
] as const;

const cell = (value: string | undefined): string => {
  const safe = value !== undefined && /^[=+\-@\t\r]/.test(value) ? `'${value}` : (value ?? '');
  return `"${safe.replaceAll('"', '""')}"`;
};

export const toCsv = (rows: AuditEntry[]): string =>
  [COLUMNS.join(','), ...rows.map((r) => COLUMNS.map((c) => cell(r[c])).join(','))].join('\r\n') +
  '\r\n';

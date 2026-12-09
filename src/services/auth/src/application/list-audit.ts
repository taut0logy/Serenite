import {
  AUDIT_CSV_MAX,
  AUDIT_PAGE,
  decodeCursor,
  encodeCursor,
  toCsv,
  type AuditEntry,
  type AuditFilter,
} from '../domain/audit.js';
import type { AuditStore, Clock } from './ports.js';

export class InvalidCursorError extends Error {}

export async function listAudit(
  store: AuditStore,
  filter: AuditFilter,
  cursor?: string,
): Promise<{ items: AuditEntry[]; next?: string }> {
  const after = cursor === undefined ? undefined : decodeCursor(cursor);
  if (after === null) throw new InvalidCursorError();
  const rows = await store.list(filter, AUDIT_PAGE + 1, after);
  const items = rows.slice(0, AUDIT_PAGE);
  const last = items.at(-1);
  return rows.length > AUDIT_PAGE && last ? { items, next: encodeCursor(last) } : { items };
}

export async function exportAudit(
  deps: { store: AuditStore; clock: Clock; newId: () => string },
  actor: { userId: string; role: string },
  filter: AuditFilter,
  requestId: string,
): Promise<{ csv: string; truncated: boolean }> {
  const found = await deps.store.list(filter, AUDIT_CSV_MAX + 1);
  const truncated = found.length > AUDIT_CSV_MAX;
  const rows = found.slice(0, AUDIT_CSV_MAX);
  await deps.store.append({
    id: deps.newId(),
    at: deps.clock().toISOString(),
    actorId: actor.userId,
    actorRole: actor.role,
    action: 'audit.exported',
    targetType: 'audit',
    targetId: 'audit',
    service: 'auth',
    ...(truncated && { reason: `truncated at ${AUDIT_CSV_MAX} rows` }),
    requestId,
  });
  return { csv: toCsv(rows), truncated };
}

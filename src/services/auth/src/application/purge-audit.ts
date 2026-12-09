import { AUDIT_RETENTION_DAYS } from '../domain/audit.js';
import type { AuditStore, Clock } from './ports.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export const purgeAudit = (deps: { store: AuditStore; clock: Clock }): Promise<number> =>
  deps.store.purgeBefore(new Date(deps.clock().getTime() - AUDIT_RETENTION_DAYS * DAY_MS));

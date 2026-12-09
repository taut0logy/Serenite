import type { EventEnvelope } from '@serenite/contracts';
import type { AuditEntry } from '../domain/audit.js';

interface AdminActionData {
  actorId: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  reason?: string | undefined;
  requestId: string;
  at: string;
}

export const entryFromEvent = (event: EventEnvelope<AdminActionData>): AuditEntry => ({
  id: event.id,
  service: event.source,
  ...event.data,
});

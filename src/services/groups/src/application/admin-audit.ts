import { GroupsAdminAction } from '@serenite/contracts';
import { pending, type PendingEvent } from './pending-event.js';
import type { Actor } from './user-ports.js';

export interface AuditCtx {
  actorId: string;
  actorRole: 'admin' | 'responder';
  requestId: string;
  reason?: string;
}

export const auditCtx = (actor: Actor, requestId: string, reason?: string): AuditCtx => ({
  actorId: actor.userId,
  actorRole: actor.roles.includes('admin') ? 'admin' : 'responder',
  requestId,
  ...(reason !== undefined && { reason }),
});

export const adminAudit = (
  ctx: AuditCtx,
  at: Date,
  a: { action: string; targetType: string; targetId: string },
): PendingEvent => pending(GroupsAdminAction, { ...a, ...ctx, at: at.toISOString() });

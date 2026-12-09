import { SupportClaimed } from '@serenite/contracts';
import { adminAudit, type AuditCtx } from './admin-audit.js';
import { supportOpened } from './open-thread.js';
import { pending, type SupportDeps } from './ports.js';

export async function assignResponder(
  deps: SupportDeps,
  ctx: AuditCtx,
  threadId: string,
  responderId: string,
): Promise<void> {
  const now = deps.clock();
  await deps.support.assign(threadId, responderId, now, (t, released) => [
    ...(released ? [supportOpened(t)] : []),
    pending(SupportClaimed, {
      threadId: t.id,
      memberId: t.memberId,
      responderId,
      claimedAt: now.toISOString(),
    }),
    adminAudit(ctx, now, { action: 'support.assigned', targetType: 'thread', targetId: t.id }),
  ]);
}

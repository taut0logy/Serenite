import { SupportClosed } from '@serenite/contracts';
import { adminAudit, auditCtx } from './admin-audit.js';
import { supportOpened } from './open-thread.js';
import { pending, type Actor, type SupportDeps, type SupportThread } from './ports.js';
import { notOwn, toView, type ThreadView } from './thread-view.js';

export async function closeThread(
  deps: SupportDeps,
  actor: Actor,
  id: string,
  requestId: string,
): Promise<ThreadView> {
  await notOwn(deps, actor, id);
  const now = deps.clock();
  const audit = (t: SupportThread, action: string) =>
    adminAudit(auditCtx(actor, requestId), now, {
      action,
      targetType: 'thread',
      targetId: t.id,
    });
  const closed = await deps.support.close(
    id,
    actor.userId,
    now,
    (t) => [supportOpened(t), audit(t, 'support.reopened')],
    (t) => [
      pending(SupportClosed, {
        threadId: t.id,
        memberId: t.memberId,
        closedAt: (t.closedAt ?? now).toISOString(),
      }),
      audit(t, 'support.closed'),
    ],
  );
  return toView(deps, actor.userId, closed);
}

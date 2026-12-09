import { adminAudit, auditCtx } from './admin-audit.js';
import { supportOpened } from './open-thread.js';
import type { Actor, SupportDeps } from './ports.js';
import { notOwn, toView, type ThreadView } from './thread-view.js';

export async function releaseThread(
  deps: SupportDeps,
  actor: Actor,
  id: string,
  requestId: string,
): Promise<ThreadView> {
  await notOwn(deps, actor, id);
  const admin = actor.roles.includes('admin');
  const now = deps.clock();
  const t = await deps.support.release(id, actor.userId, admin, now, (r) => [
    supportOpened(r),
    adminAudit(auditCtx(actor, requestId), now, {
      action: 'support.released',
      targetType: 'thread',
      targetId: r.id,
    }),
  ]);
  return toView(deps, actor.userId, t);
}

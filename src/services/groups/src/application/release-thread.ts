import { supportOpened } from './open-thread.js';
import type { Actor, SupportDeps } from './ports.js';
import { notOwn, toView, type ThreadView } from './thread-view.js';

export async function releaseThread(
  deps: SupportDeps,
  actor: Actor,
  id: string,
): Promise<ThreadView> {
  await notOwn(deps, actor, id);
  const admin = actor.roles.includes('admin');
  const t = await deps.support.release(id, actor.userId, admin, deps.clock(), (r) => [
    supportOpened(r),
  ]);
  return toView(deps, actor.userId, t);
}

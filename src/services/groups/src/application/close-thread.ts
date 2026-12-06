import { supportOpened } from './open-thread.js';
import type { Actor, SupportDeps } from './ports.js';
import { notOwn, toView, type ThreadView } from './thread-view.js';

export async function closeThread(
  deps: SupportDeps,
  actor: Actor,
  id: string,
): Promise<ThreadView> {
  await notOwn(deps, actor, id);
  const closed = await deps.support.close(id, actor.userId, deps.clock(), (t) => [
    supportOpened(t),
  ]);
  return toView(deps, actor.userId, closed);
}

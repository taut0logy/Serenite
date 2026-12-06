import type { Actor, SupportDeps } from './ports.js';
import { toView, type ThreadView } from './thread-view.js';

export async function closeThread(
  deps: SupportDeps,
  actor: Actor,
  id: string,
): Promise<ThreadView> {
  return toView(deps, actor.userId, await deps.support.close(id, actor.userId, deps.clock()));
}

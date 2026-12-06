import { readable, toView, type ThreadView } from './thread-view.js';
import type { Actor, SupportDeps } from './ports.js';

export async function getThread(
  deps: SupportDeps,
  actor: Actor,
  id: string,
  after?: string,
): Promise<ThreadView> {
  return toView(deps, actor.userId, await readable(deps, actor, id), after);
}

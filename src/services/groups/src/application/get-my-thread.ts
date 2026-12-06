import { toView, type ThreadView } from './thread-view.js';
import type { Actor, SupportDeps } from './ports.js';

export async function getMyThread(
  deps: SupportDeps,
  actor: Actor,
  after?: string,
): Promise<ThreadView | null> {
  const thread = await deps.support.byMember(actor.userId);
  return thread && toView(deps, actor.userId, thread, after);
}

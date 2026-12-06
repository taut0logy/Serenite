import { SupportClaimed } from '@serenite/contracts';
import { pending, type Actor, type SupportDeps } from './ports.js';
import { notOwn, toView, type ThreadView } from './thread-view.js';

export async function claimThread(
  deps: SupportDeps,
  actor: Actor,
  id: string,
): Promise<ThreadView> {
  await notOwn(deps, actor, id);
  const now = deps.clock();
  const thread = await deps.support.claim(id, actor.userId, now, (t) => [
    pending(SupportClaimed, {
      threadId: t.id,
      memberId: t.memberId,
      responderId: actor.userId,
      claimedAt: now.toISOString(),
    }),
  ]);
  return toView(deps, actor.userId, thread);
}

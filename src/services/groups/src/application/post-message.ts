import { SupportMessage } from '@serenite/contracts';
import { GroupError, pending, type Actor, type SupportDeps } from './ports.js';
import { isStaff } from './thread-view.js';

// The member writes to their own open or claimed thread; only the holder writes as a responder.
export async function postMessage(deps: SupportDeps, actor: Actor, threadId: string, text: string) {
  const { id, createdAt } = await deps.support.post(
    {
      id: deps.newId(),
      threadId,
      senderId: actor.userId,
      text,
      clock: deps.clock,
      decide: (t) => {
        const owner = t.memberId === actor.userId;
        if (!owner && !isStaff(actor)) throw new GroupError('support.not_found');
        if (!owner && t.claimedBy !== actor.userId) throw new GroupError('support.not_holder');
        if (t.status === 'closed') throw new GroupError('support.closed');
      },
    },
    (t, m) => [
      pending(SupportMessage, {
        threadId: t.id,
        memberId: t.memberId,
        messageId: m.id,
        senderId: actor.userId,
        sentAt: m.createdAt.toISOString(),
      }),
    ],
  );
  return { id, sentAt: createdAt.toISOString() };
}

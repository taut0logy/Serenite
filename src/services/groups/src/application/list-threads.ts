import { iso, nameOf } from './thread-view.js';
import type { SupportDeps, SupportThread } from './ports.js';

const QUEUE_LIMIT = 100;

export async function listThreads(deps: SupportDeps) {
  const rows = await deps.support.queue(QUEUE_LIMIT);
  return Promise.all(
    rows.map(async (t) => ({
      id: t.id,
      status: t.status as Exclude<SupportThread['status'], 'closed'>,
      openedAt: t.openedAt.toISOString(),
      claimedAt: iso(t.claimedAt),
      memberName: (await nameOf(deps, t.memberId))!,
      responderName: await nameOf(deps, t.claimedBy),
      messageCount: t.messageCount,
      lastMessageAt: iso(t.lastMessageAt),
    })),
  );
}

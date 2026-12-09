import { displayName } from '../domain/display-name.js';
import type { QueueCursor, SupportDeps, SupportThread } from './ports.js';
import { iso } from './thread-view.js';

export async function listThreads(deps: SupportDeps, limit: number, after?: QueueCursor) {
  const rows = await deps.support.queue(limit + 1, after);
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  const people = [
    ...new Set(page.flatMap((t) => (t.claimedBy ? [t.memberId, t.claimedBy] : [t.memberId]))),
  ];
  const names = await deps.directory.names(people);
  const nameOf = (id: string | null) => (id === null ? null : displayName(names.get(id) ?? null));
  return {
    items: page.map((t) => ({
      id: t.id,
      status: t.status as Exclude<SupportThread['status'], 'closed'>,
      openedAt: t.openedAt.toISOString(),
      reason: t.reason,
      level: t.level,
      claimedAt: iso(t.claimedAt),
      memberName: nameOf(t.memberId)!,
      responderName: nameOf(t.claimedBy),
      messageCount: t.messageCount,
      lastMessageAt: iso(t.lastMessageAt),
    })),
    next:
      rows.length > limit && last
        ? {
            status: last.status as 'open' | 'claimed',
            openedAt: last.openedAt,
            id: last.id,
          }
        : null,
  };
}

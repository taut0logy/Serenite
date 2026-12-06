import { activeGroup, canManage } from './access.js';
import { toOccurrenceView, type OccurrenceView } from './occurrence-view.js';
import { GroupError, type Actor, type OccurrenceCursor, type GroupDeps } from './ports.js';

export async function listOccurrences(
  deps: GroupDeps,
  actor: Actor,
  groupId: string,
  q: { limit: number; cursor?: OccurrenceCursor | undefined },
): Promise<{ items: OccurrenceView[]; next: OccurrenceCursor | null }> {
  const group = await activeGroup(deps, groupId);
  const allowed =
    canManage(actor, group) || (await deps.memberships.isActive(actor.userId, groupId));
  if (!allowed) throw new GroupError('auth.forbidden');
  const rows = await deps.occurrences.upcoming(groupId, deps.clock(), q.limit + 1, q.cursor);
  const page = rows.slice(0, q.limit);
  const last = page.at(-1);
  return {
    items: page.map((o) => toOccurrenceView(o, deps.clock())),
    next: rows.length > q.limit && last ? { startsAt: last.startsAt, id: last.id } : null,
  };
}

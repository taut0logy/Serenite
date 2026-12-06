import { conflicts } from '../domain/conflicts.js';
import { toViews } from './group-view.js';
import type { GroupDeps } from './ports.js';

// Eight weeks of a weekly group; further out slots are not stored yet anyway.
const UPCOMING = 8;

export async function myGroups(deps: GroupDeps, userId: string) {
  const active = await deps.memberships.mine(userId);
  const [groups, led] = await Promise.all([
    deps.groups.page(
      50,
      undefined,
      active.map((m) => m.groupId),
    ),
    deps.groups.ledBy(userId),
  ]);
  const views = new Map((await toViews(deps, groups, userId)).map((v) => [v.id, v]));
  const upcoming = await Promise.all(
    active.map((m) => deps.occurrences.upcoming(m.groupId, deps.clock(), UPCOMING)),
  );
  const overlaps = conflicts(upcoming.flat().filter((o) => o.status === 'scheduled'));
  return {
    memberships: active.flatMap((m) => {
      const group = views.get(m.groupId);
      return group
        ? [{ group, joinedAt: m.joinedAt, conflictsWith: overlaps.get(m.groupId) ?? [] }]
        : [];
    }),
    facilitating: await toViews(deps, led, userId),
  };
}

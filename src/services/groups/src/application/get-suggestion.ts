import { toViews } from './group-view.js';
import type { SuggestionDeps } from './ports.js';

export async function getSuggestion(deps: SuggestionDeps, userId: string) {
  const s = await deps.suggestions.pending(userId);
  if (!s) return null;
  const groups = await deps.groups.page(50, undefined, [
    s.currentGroupId,
    ...s.alternatives.map((a) => a.groupId),
  ]);
  const views = new Map((await toViews(deps, groups, userId)).map((v) => [v.id, v]));
  const currentGroup = views.get(s.currentGroupId);
  if (!currentGroup) return null;
  const alternatives = s.alternatives.flatMap((a) => {
    const group = views.get(a.groupId);
    return group ? [{ group, reasons: s.domains }] : [];
  });
  if (alternatives.length === 0) {
    await deps.suggestions.withdraw(userId, deps.clock());
    return null;
  }
  return { id: s.id, trigger: s.trigger, currentGroup, alternatives };
}

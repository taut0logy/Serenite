import { pendingSuggestion } from './dismiss-suggestion.js';
import { joinGroup } from './join-group.js';
import { leaveGroup } from './leave-group.js';
import { GroupError, JoinRefusedError, type SuggestionDeps } from './ports.js';

// A retry after a partial accept finds the join or the leave already done and carries on.
export async function acceptSuggestion(
  deps: SuggestionDeps,
  userId: string,
  id: string,
  choice: { groupId: string; leaveCurrent: boolean },
): Promise<void> {
  const s = await pendingSuggestion(deps, userId, id);
  if (!s.alternatives.some((a) => a.groupId === choice.groupId)) {
    throw new GroupError('request.invalid');
  }
  await joinGroup(
    deps,
    userId,
    choice.groupId,
    choice.leaveCurrent ? s.currentGroupId : undefined,
  ).catch((err: unknown) => {
    if (!(err instanceof JoinRefusedError && err.reason === 'already_member')) throw err;
  });
  if (choice.leaveCurrent) {
    await leaveGroup(deps, userId, s.currentGroupId, 'rematched').catch((err: unknown) => {
      if (!(err instanceof GroupError && err.code === 'group.not_member')) throw err;
    });
  }
  if (!(await deps.suggestions.resolve(id, 'accepted', choice.groupId, deps.clock()))) {
    throw new GroupError('suggestion.not_pending');
  }
}

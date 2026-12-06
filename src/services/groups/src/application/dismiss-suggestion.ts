import { GroupError, type Suggestion, type SuggestionDeps } from './ports.js';

export async function pendingSuggestion(
  deps: SuggestionDeps,
  userId: string,
  id: string,
): Promise<Suggestion> {
  const s = await deps.suggestions.get(id, userId);
  if (!s) throw new GroupError('suggestion.not_found');
  if (s.status !== 'pending') throw new GroupError('suggestion.not_pending');
  return s;
}

export async function dismissSuggestion(
  deps: SuggestionDeps,
  userId: string,
  id: string,
): Promise<void> {
  await pendingSuggestion(deps, userId, id);
  if (!(await deps.suggestions.resolve(id, 'dismissed', null, deps.clock()))) {
    throw new GroupError('suggestion.not_pending');
  }
}

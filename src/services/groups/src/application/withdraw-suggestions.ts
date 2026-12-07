import type { Clock, SuggestionStore } from './ports.js';

export const withdrawSuggestions = (
  deps: { suggestions: SuggestionStore; clock: Clock },
  userId: string,
): Promise<void> => deps.suggestions.withdraw(userId, deps.clock());

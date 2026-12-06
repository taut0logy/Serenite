import type { Clock, SuggestionStore } from './ports.js';

// Risk escalation calls this; ending the current seat withdraws inside its own transaction.
export const withdrawSuggestions = (
  deps: { suggestions: SuggestionStore; clock: Clock },
  userId: string,
): Promise<void> => deps.suggestions.withdraw(userId, deps.clock());

import type { RematchProposed } from '@serenite/contracts';
import type { z } from 'zod';
import type { Clock, SuggestionStore } from './ports.js';

export const storeSuggestion = (
  deps: { suggestions: SuggestionStore; clock: Clock },
  p: z.infer<typeof RematchProposed.data>,
): Promise<void> =>
  deps.suggestions.store(
    {
      id: p.proposalId,
      userId: p.userId,
      currentGroupId: p.currentGroupId,
      trigger: p.trigger,
      alternatives: p.alternatives,
      domains: p.domains,
    },
    new Date(p.proposedAt),
    deps.clock(),
  );

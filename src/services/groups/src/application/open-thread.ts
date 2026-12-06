import { SupportOpened } from '@serenite/contracts';
import { withdrawSuggestions } from './withdraw-suggestions.js';
import { pending, type PendingEvent, type SupportDeps, type SupportThread } from './ports.js';

export const supportOpened = (t: SupportThread): PendingEvent =>
  pending(SupportOpened, {
    threadId: t.id,
    memberId: t.memberId,
    openedAt: t.openedAt.toISOString(),
  });

export async function openThread(
  deps: SupportDeps,
  escalation: { userId: string; assessmentId: string; escalatedAt: string },
): Promise<void> {
  await deps.support.open(
    {
      id: deps.newId(),
      memberId: escalation.userId,
      assessmentId: escalation.assessmentId,
      at: new Date(escalation.escalatedAt),
    },
    (t) => [supportOpened(t)],
  );
  await withdrawSuggestions(deps, escalation.userId);
}

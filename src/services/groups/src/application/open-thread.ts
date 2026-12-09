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
      reason: 'assessment',
      level: null,
      at: new Date(escalation.escalatedAt),
    },
    (t) => [supportOpened(t)],
  );
  await withdrawSuggestions(deps, escalation.userId);
}

export async function openCompanionThread(
  deps: SupportDeps,
  flag: { userId: string; level: number; at: string },
): Promise<void> {
  if (flag.level < 2) return;
  await deps.support.open(
    {
      id: deps.newId(),
      memberId: flag.userId,
      assessmentId: null,
      reason: 'companion',
      level: flag.level,
      at: new Date(flag.at),
    },
    (t) => [supportOpened(t)],
  );
}

import { SupportOpened } from '@serenite/contracts';
import { pending, type SupportDeps } from './ports.js';

export const openThread = (
  deps: SupportDeps,
  escalation: { userId: string; assessmentId: string; escalatedAt: string },
): Promise<void> =>
  deps.support.open(
    {
      id: deps.newId(),
      memberId: escalation.userId,
      assessmentId: escalation.assessmentId,
      at: new Date(escalation.escalatedAt),
    },
    (t) => [
      pending(SupportOpened, {
        threadId: t.id,
        memberId: t.memberId,
        openedAt: t.openedAt.toISOString(),
      }),
    ],
  );

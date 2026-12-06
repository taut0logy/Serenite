import type { RematchResolved } from '@serenite/contracts';
import type { z } from 'zod';
import type { MatcherConfig } from '../config.js';
import type { RematchStore } from './ports.js';

const DAY_MS = 86_400_000;

export async function resolveProposal(
  deps: { rematch: RematchStore; config: MatcherConfig },
  data: z.infer<typeof RematchResolved.data>,
  now: Date,
): Promise<void> {
  const open = await deps.rematch.findOpen(data.proposalId);
  if (!open) return;
  await deps.rematch.close(data.proposalId, data.outcome, now);
  if (data.outcome === 'dismissed') {
    const until = new Date(now.getTime() + deps.config.rematchCooldownDays * DAY_MS);
    await deps.rematch.startCooldown(open.userId, open.trigger, until);
  }
}

import { RematchResolved } from '@serenite/contracts';
import { pending } from './ports.js';

export const rematchResolved = (
  r: { proposalId: string; userId: string; outcome: 'accepted' | 'dismissed' | 'withdrawn' },
  groupId: string | null,
  at: Date,
) => pending(RematchResolved, { ...r, groupId, resolvedAt: at.toISOString() });

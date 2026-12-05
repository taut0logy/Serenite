import { z } from 'zod';
import { defineEvent } from './events.js';

const id = z.string().min(1);

export const RematchProposed = defineEvent({
  service: 'matcher',
  aggregate: 'rematch',
  name: 'proposed',
  version: 1,
  data: z.object({
    proposalId: id,
    userId: id,
    currentGroupId: id,
    trigger: z.enum(['assessment', 'group_small', 'facilitator_missing']),
    alternatives: z
      .array(z.object({ groupId: id, score: z.number().int().min(0).max(100) }))
      .min(1)
      .max(3),
    domains: z.array(z.string()).max(2),
    proposedAt: z.iso.datetime(),
  }),
});

export const MatcherUserPurged = defineEvent({
  service: 'matcher',
  aggregate: 'user',
  name: 'purged',
  version: 1,
  data: z.object({ userId: id }),
});

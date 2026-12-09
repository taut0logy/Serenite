import { z } from 'zod';

export const reason = z.string().trim().min(1).max(500);

export const memberParams = z.object({ id: z.uuid(), userId: z.string().min(1).max(200) });
export const threadParams = z.object({ threadId: z.uuid() });

export const removeBody = z.strictObject({ reason });
export const memberMoveBody = z.strictObject({ toGroupId: z.uuid(), reason });
export const capacityBody = z.strictObject({
  capacity: z.number().int().min(3).max(12),
  waitlist: z.boolean(),
});
export const assignBody = z.strictObject({ responderId: z.string().min(1).max(200), reason });

export const membersResponse = z.array(
  z.object({ userId: z.string(), name: z.string(), joinedAt: z.iso.datetime() }),
);

export const healthResponse = z.object({
  open: z.array(
    z.object({
      id: z.uuid(),
      ageBand: z.enum(['under_hour', 'hours', 'day_plus']),
      assigned: z.boolean(),
      reason: z.enum(['assessment', 'companion']),
      levelWord: z.enum(['concerned', 'urgent', 'emergency']).optional(),
    }),
  ),
  unassigned: z.number().int(),
});

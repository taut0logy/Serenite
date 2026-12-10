import { z } from 'zod';

const count = z.number().int().nullable();

export const overviewQuery = z.object({ weeks: z.coerce.number().int().min(1).max(26).default(8) });

export const overviewView = z.object({
  weeks: z.array(
    z.object({
      week: z.string(),
      signUps: count,
      assessments: count,
      activeGroups: count,
      attendance: count,
      diaryWriters: count,
      companionRisk: z.object({ concerned: count, urgent: count, emergency: count }),
    }),
  ),
});

export const failedQuery = z.object({ cursor: z.coerce.number().int().min(0).default(0) });

export const failedView = z.object({
  items: z.array(
    z.object({
      seq: z.number().int(),
      service: z.string(),
      consumer: z.string(),
      type: z.string(),
      subjectId: z.string(),
      error: z.string(),
      ageSeconds: z.number().int(),
      attempts: z.number().int().nullable(),
      keys: z.array(z.string()),
      retryable: z.boolean(),
    }),
  ),
  nextCursor: z.number().int().nullable(),
});

export const seqParams = z.object({ seq: z.coerce.number().int().min(1) });
export const reasonBody = z.strictObject({ reason: z.string().trim().min(1).max(500) });

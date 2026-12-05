import { z } from 'zod';

export const EligibilitySnapshot = z.object({
  userId: z.string().min(1),
  assessmentId: z.string().min(1),
  overallSeverity: z.enum(['MINIMAL', 'MILD', 'MODERATE', 'SEVERE']),
  riskEscalated: z.boolean(),
  completedAt: z.iso.datetime(),
});
export type EligibilitySnapshot = z.infer<typeof EligibilitySnapshot>;

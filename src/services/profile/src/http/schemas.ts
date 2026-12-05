import { z } from 'zod';

const int = z.number().int();
export const bandSchema = z.enum(['MINIMAL', 'MILD', 'MODERATE', 'SEVERE']);

export const submitBody = z.object({
  sittingId: z.uuid(),
  parameterSetId: z.string().min(1).max(100),
  thetas: z.record(
    z.string().max(40),
    z.object({ theta: z.number().min(-4).max(4), se: z.number().positive().max(1.5) }),
  ),
  anchors: z.object({
    phq9Raw: int,
    gad7Raw: int,
    pcptsd5Raw: int.nullable(),
    phq9Item9: int,
  }),
  traumaExposed: z.boolean(),
  priorities: z.array(z.string().max(40)).length(5),
  freeTextRiskDetected: z.boolean(),
  qualityFlagged: z.boolean(),
  claimedBand: bandSchema,
  responses: z
    .string()
    .min(1)
    .max(65536)
    .regex(/^[A-Za-z0-9_-]+$/),
});

export const submitResponse = z.object({
  id: z.uuid(),
  completedAt: z.iso.datetime(),
  overallSeverity: bandSchema,
  riskFlag: z.boolean(),
  riskEscalated: z.boolean(),
  reassessDueAt: z.iso.datetime(),
});

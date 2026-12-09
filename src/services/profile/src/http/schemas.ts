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

export const listQuery = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20).describe('Deprecated, ignored.'),
  cursor: z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,16}$/)
    .optional()
    .describe('Deprecated, ignored.'),
});

export const assessmentView = z.object({
  id: z.uuid(),
  completedAt: z.iso.datetime(),
  overallSeverity: bandSchema,
  riskFlag: z.boolean(),
  riskEscalated: z.boolean(),
  thetas: z.record(z.string(), z.object({ theta: z.number(), se: z.number() })),
  qualityFlagged: z.boolean(),
  traumaExposed: z.boolean(),
  priorities: z.array(z.string()),
});

export const listResponse = z.object({
  items: z.array(assessmentView),
  nextCursor: z.string().nullable(),
});

export const memberBandsResponse = z.array(
  z.strictObject({
    completedAt: z.iso.datetime(),
    instrument: z.literal('phq9-gad7'),
    band: bandSchema,
  }),
);

export const comparisonResponse = z.object({
  domains: z
    .array(z.object({ domain: z.string(), verdict: z.enum(['improved', 'worsened', 'stable']) }))
    .nullable(),
});

export const reassessmentResponse = z.object({
  hasAssessment: z.boolean(),
  lastCompletedAt: z.iso.datetime().nullable(),
  dueAt: z.iso.datetime().nullable(),
  due: z.boolean(),
});

export const draftBody = z.object({
  sittingId: z.uuid(),
  expectedVersion: int.min(0),
  blob: z
    .string()
    .min(1)
    .max(65536)
    .regex(/^[A-Za-z0-9_-]+$/),
});

export const draftResponse = z.object({
  sittingId: z.uuid(),
  version: int,
  blob: z.string(),
  updatedAt: z.iso.datetime(),
});

export const consentBody = z.object({ consented: z.boolean() });
export const consentResponse = z.object({
  consented: z.boolean(),
  changedAt: z.iso.datetime().nullable(),
});

export const researchConsentBody = consentBody;
export const researchConsentResponse = consentResponse;

export const contributionBody = z.object({
  respondentKey: z.uuid(),
  parameterSetId: z.string().min(1).max(100),
  responses: z
    .array(
      z.object({
        itemId: z.string().min(1).max(40),
        value: int,
        responseTimeMs: int.min(0).max(3_600_000).optional(),
      }),
    )
    .min(1)
    .max(150),
});
export const contributionResponse = z.object({ stored: int });

export const classifyBody = z.object({
  itemId: z.string().min(1).max(40),
  text: z.string().min(1).max(500),
});
export const classifyResponse = z.object({
  optionIndex: int.nullable(),
  riskDetected: z.boolean(),
});

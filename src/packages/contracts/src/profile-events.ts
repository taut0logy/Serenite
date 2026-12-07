import { z } from 'zod';
import { defineEvent } from './events.js';

const id = z.string().min(1);
const band = z.enum(['MINIMAL', 'MILD', 'MODERATE', 'SEVERE']);

const assessment = <T>(aggregate: string, name: string, data: z.ZodType<T>) =>
  defineEvent({ service: 'profile', aggregate, name, version: 1, data });

export const AssessmentCompleted = assessment(
  'assessment',
  'completed',
  z.object({
    userId: id,
    assessmentId: id,
    parameterSetId: z.string().min(1),
    completedAt: z.iso.datetime(),
    thetas: z.record(z.string(), z.object({ theta: z.number(), se: z.number() })),
    overallSeverity: band,
    riskFlag: z.boolean(),
    riskEscalated: z.boolean(),
    traumaExposed: z.boolean(),
    priorities: z.array(z.string()),
    qualityFlagged: z.boolean(),
  }),
);

// Strict: a new field here is a privacy decision and needs a new version.
export const AssessmentSummary = assessment(
  'assessment',
  'summary',
  z.strictObject({
    userId: id,
    assessmentId: id,
    completedAt: z.iso.datetime(),
    overallSeverity: band,
    riskFlag: z.boolean(),
    riskEscalated: z.boolean(),
    reassessDueAt: z.iso.datetime(),
  }),
);

export const RiskEscalated = assessment(
  'risk',
  'escalated',
  z.strictObject({
    userId: id,
    assessmentId: id,
    reason: z.enum(['direct', 'combination']),
    escalatedAt: z.iso.datetime(),
  }),
);

export const ConsentChanged = assessment(
  'consent',
  'changed',
  z.object({ userId: id, consented: z.boolean(), changedAt: z.iso.datetime() }),
);

export const ResearchConsentChanged = assessment(
  'researchConsent',
  'changed',
  z.strictObject({ userId: id, consented: z.boolean(), changedAt: z.iso.datetime() }),
);

export const UserPurged = assessment('user', 'purged', z.object({ userId: id }));

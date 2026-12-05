import type { Band } from '@serenite/assessment-banks';

export interface LatestAssessment {
  id: string;
  userId: string;
  overallSeverity: Band;
  riskEscalated: boolean;
  completedAt: Date;
}

const ESCALATION_HOLD_MS = 7 * 24 * 60 * 60 * 1000;

// A benign retake must not reopen the peer-group gate right after an escalation.
export const eligibility = (
  latest: LatestAssessment,
  lastEscalatedAt: Date | null,
  now: Date,
): LatestAssessment => ({
  ...latest,
  riskEscalated:
    latest.riskEscalated ||
    (lastEscalatedAt !== null && now.getTime() - lastEscalatedAt.getTime() < ESCALATION_HOLD_MS),
});

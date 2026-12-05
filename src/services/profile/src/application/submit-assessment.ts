import { AssessmentCompleted, AssessmentSummary, RiskEscalated } from '@serenite/contracts';
import { reassessDueAt } from '../domain/cadence.js';
import { verifySubmission, type SubmissionInput } from '../domain/submission.js';
import {
  AlreadySubmittedError,
  pending,
  type AssessmentStore,
  type Clock,
  type PendingEvent,
} from './ports.js';

export interface SubmitDeps {
  store: AssessmentStore;
  clock: Clock;
  newId: () => string;
}

export type Submission = SubmissionInput & {
  sittingId: string;
  qualityFlagged: boolean;
  responses: string;
};

export interface SubmitResult {
  id: string;
  completedAt: Date;
  overallSeverity: SubmissionInput['claimedBand'];
  riskFlag: boolean;
  riskEscalated: boolean;
  reassessDueAt: Date;
}

export async function submitAssessment(
  deps: SubmitDeps,
  userId: string,
  input: Submission,
): Promise<SubmitResult> {
  const outcome = verifySubmission(input);
  const id = deps.newId();
  const completedAt = deps.clock();
  const dueAt = reassessDueAt(completedAt, outcome.riskEscalated);
  const iso = completedAt.toISOString();
  const events: PendingEvent[] = [
    pending(AssessmentCompleted, {
      userId,
      assessmentId: id,
      parameterSetId: input.parameterSetId,
      completedAt: iso,
      thetas: input.thetas,
      overallSeverity: outcome.overallSeverity,
      riskFlag: outcome.riskFlag,
      riskEscalated: outcome.riskEscalated,
      traumaExposed: input.traumaExposed,
      priorities: input.priorities,
      qualityFlagged: input.qualityFlagged,
    }),
    pending(AssessmentSummary, {
      userId,
      assessmentId: id,
      completedAt: iso,
      overallSeverity: outcome.overallSeverity,
      riskFlag: outcome.riskFlag,
      riskEscalated: outcome.riskEscalated,
      reassessDueAt: dueAt.toISOString(),
    }),
  ];
  if (outcome.riskReason) {
    events.push(
      pending(RiskEscalated, {
        userId,
        assessmentId: id,
        reason: outcome.riskReason,
        escalatedAt: iso,
      }),
    );
  }
  const saved = await deps.store.save(
    {
      id,
      userId,
      sittingId: input.sittingId,
      parameterSetId: input.parameterSetId,
      completedAt,
      thetas: input.thetas,
      anchors: input.anchors,
      overallSeverity: outcome.overallSeverity,
      riskFlag: outcome.riskFlag,
      riskEscalated: outcome.riskEscalated,
      traumaExposed: input.traumaExposed,
      priorities: input.priorities,
      qualityFlagged: input.qualityFlagged,
      responses: input.responses,
    },
    events,
  );
  if (!saved) throw new AlreadySubmittedError();
  return {
    id,
    completedAt,
    overallSeverity: outcome.overallSeverity,
    riskFlag: outcome.riskFlag,
    riskEscalated: outcome.riskEscalated,
    reassessDueAt: dueAt,
  };
}

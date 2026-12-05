import {
  deriveOutcome,
  DOMAINS,
  InvalidAnchorsError,
  PARAMETER_SET_ID,
  PRIORITIES,
  type AnchorScores,
  type Band,
  type Outcome,
} from '@serenite/assessment-banks';

export interface SubmissionInput {
  parameterSetId: string;
  thetas: Record<string, { theta: number; se: number }>;
  anchors: AnchorScores;
  traumaExposed: boolean;
  priorities: string[];
  freeTextRiskDetected: boolean;
  claimedBand: Band;
}

export type SubmissionRejection =
  'assessment.unknown_parameter_set' | 'assessment.invalid_submission' | 'assessment.band_mismatch';

export class SubmissionRejected extends Error {
  constructor(readonly code: SubmissionRejection) {
    super(code);
    this.name = 'SubmissionRejected';
  }
}

const sameSet = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && new Set(a).size === a.length && b.every((x) => a.includes(x));

// The server derives band and risk from the anchors; the client only claims them.
export function verifySubmission(input: SubmissionInput): Outcome {
  if (input.parameterSetId !== PARAMETER_SET_ID) {
    throw new SubmissionRejected('assessment.unknown_parameter_set');
  }
  const domains = DOMAINS.filter((d) => d !== 'trauma' || input.traumaExposed);
  if (
    !sameSet(Object.keys(input.thetas), domains) ||
    (input.anchors.pcptsd5Raw !== null) !== input.traumaExposed ||
    !sameSet(input.priorities, PRIORITIES)
  ) {
    throw new SubmissionRejected('assessment.invalid_submission');
  }
  let outcome: Outcome;
  try {
    outcome = deriveOutcome(input.anchors, input.freeTextRiskDetected);
  } catch (err) {
    if (err instanceof InvalidAnchorsError) {
      throw new SubmissionRejected('assessment.invalid_submission');
    }
    throw err;
  }
  if (input.claimedBand !== outcome.overallSeverity) {
    throw new SubmissionRejected('assessment.band_mismatch');
  }
  return outcome;
}

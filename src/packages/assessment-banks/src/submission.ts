import { estimateTheta, responseQuality, type Estimate } from '@serenite/cat-engine';
import { anchorScores } from './anchors.js';
import { DOMAINS, type Domain, type Priority } from './domains.js';
import { deriveOutcome, type AnchorScores, type Band } from './outcome.js';
import { PARAMETER_SET_ID } from './parameter-set.js';
import { nextStep, type Session } from './session.js';

export interface Submission {
  parameterSetId: string;
  thetas: Partial<Record<Domain, Estimate>>;
  anchors: AnchorScores;
  traumaExposed: boolean;
  priorities: Priority[];
  freeTextRiskDetected: boolean;
  qualityFlagged: boolean;
  claimedBand: Band;
}

export function toSubmission(session: Session): Submission {
  if (nextStep(session).type !== 'done' || !session.priorities)
    throw new Error('sitting is not complete');
  const anchors = anchorScores(session.responses, session.traumaExposed);
  const thetas: Partial<Record<Domain, Estimate>> = {};
  for (const domain of DOMAINS) {
    const responses = session.responses[domain];
    if (responses?.length) thetas[domain] = estimateTheta(responses);
  }
  const all = DOMAINS.flatMap((d) => session.responses[d] ?? []);
  return {
    parameterSetId: PARAMETER_SET_ID,
    thetas,
    anchors,
    traumaExposed: session.traumaExposed,
    priorities: session.priorities,
    freeTextRiskDetected: session.riskDetected,
    qualityFlagged: responseQuality(all).flagged,
    claimedBand: deriveOutcome(anchors, session.riskDetected).overallSeverity,
  };
}

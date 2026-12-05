import type { EventDef } from '@serenite/contracts';
import type { AnchorScores, Band } from '@serenite/assessment-banks';
import type { LatestAssessment } from '../domain/eligibility.js';

export type Clock = () => Date;

export interface NewAssessment {
  id: string;
  userId: string;
  sittingId: string;
  parameterSetId: string;
  completedAt: Date;
  thetas: Record<string, { theta: number; se: number }>;
  anchors: AnchorScores;
  overallSeverity: Band;
  riskFlag: boolean;
  riskEscalated: boolean;
  traumaExposed: boolean;
  priorities: string[];
  qualityFlagged: boolean;
  responses: string;
}

export interface PendingEvent {
  def: EventDef<never>;
  data: never;
}

export const pending = <T>(def: EventDef<T>, data: T): PendingEvent =>
  ({ def, data }) as unknown as PendingEvent;

export interface AssessmentStore {
  // Stores the assessment, drops the draft and enqueues the events atomically.
  // Returns false, storing nothing, when the user already submitted this sitting.
  save(assessment: NewAssessment, events: PendingEvent[]): Promise<boolean>;
}

export interface EligibilitySource {
  find(userId: string): Promise<{ latest: LatestAssessment; lastEscalatedAt: Date | null } | null>;
}

export class AlreadySubmittedError extends Error {
  constructor() {
    super('sitting already submitted');
    this.name = 'AlreadySubmittedError';
  }
}

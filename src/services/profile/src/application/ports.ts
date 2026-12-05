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

// Validating at the source makes a field leaking into a strict event fail here.
export const pending = <T>(def: EventDef<T>, data: T): PendingEvent =>
  ({ def, data: def.data.parse(data) }) as unknown as PendingEvent;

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

export interface AssessmentRow {
  seq: number;
  id: string;
  completedAt: Date;
  overallSeverity: Band;
  riskFlag: boolean;
  riskEscalated: boolean;
  thetas: Record<string, { theta: number; se: number }>;
  qualityFlagged: boolean;
  traumaExposed: boolean;
  priorities: string[];
}

export interface AssessmentReader {
  // Newest first; only rows with seq below `before` when given.
  page(userId: string, limit: number, before?: number): Promise<AssessmentRow[]>;
}

export interface DraftRecord {
  sittingId: string;
  version: number;
  blob: string;
  updatedAt: Date;
}

export interface DraftStore {
  get(userId: string): Promise<DraftRecord | null>;
  // Compare-and-set on version; throws DraftConflictError or AlreadySubmittedError.
  put(
    userId: string,
    draft: { sittingId: string; expectedVersion: number; blob: string },
    now: Date,
  ): Promise<number>;
  delete(userId: string): Promise<void>;
}

export class DraftConflictError extends Error {
  constructor() {
    super('draft version mismatch');
    this.name = 'DraftConflictError';
  }
}

export interface UserDataPurge {
  // Deletes everything held for the user and enqueues the events atomically.
  purge(userId: string, events: PendingEvent[]): Promise<void>;
}

export interface ConsentState {
  consented: boolean;
  changedAt: Date | null;
}

export interface ConsentStore {
  get(userId: string): Promise<ConsentState>;
  // Enqueues `event` only when the value changes, with the row version as aggregateVersion.
  set(userId: string, consented: boolean, now: Date, event: PendingEvent): Promise<ConsentState>;
}

export interface Contribution {
  respondentKey: string;
  parameterSetId: string;
  contributedOn: Date;
  rows: Array<{ itemId: string; value: number; position: number; responseTimeMs: number | null }>;
}

export interface ContributionStore {
  // Stores nothing when the respondent key already has rows; returns the number added.
  add(contribution: Contribution): Promise<number>;
}

export interface TextClassifier {
  // The chosen option index, or null when unclear or the provider fails.
  classify(text: string, options: readonly string[]): Promise<number | null>;
}

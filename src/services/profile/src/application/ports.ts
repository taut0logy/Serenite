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

export interface BandRow {
  completedAt: Date;
  instrument: 'phq9-gad7';
  band: Band;
}

export interface AssessmentReader {
  page(userId: string, limit: number, before?: number): Promise<AssessmentRow[]>;
  latestPerInstrument(userId: string): Promise<AssessmentRow[]>;
  bands(userId: string): Promise<BandRow[]>;
}

export interface FacilitatesCheck {
  facilitates(facilitatorId: string, memberId: string): Promise<boolean>;
}

export class GroupsUnavailableError extends Error {
  constructor() {
    super('groups unavailable');
    this.name = 'GroupsUnavailableError';
  }
}

export interface AdminAuditSink {
  record(event: PendingEvent): Promise<void>;
}

export interface DraftRecord {
  sittingId: string;
  version: number;
  blob: string;
  updatedAt: Date;
}

export interface DraftStore {
  get(userId: string): Promise<DraftRecord | null>;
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
  purge(userId: string, events: PendingEvent[]): Promise<void>;
}

export interface ConsentState {
  consented: boolean;
  changedAt: Date | null;
}

export interface ConsentStore {
  get(userId: string): Promise<ConsentState>;
  set(userId: string, consented: boolean, now: Date, event: PendingEvent): Promise<ConsentState>;
}

export interface ResearchConsentStore {
  get(userId: string): Promise<ConsentState>;
  set(userId: string, consented: boolean, now: Date, event: PendingEvent): Promise<ConsentState>;
}

export interface Contribution {
  respondentKey: string;
  parameterSetId: string;
  contributedOn: Date;
  rows: Array<{ itemId: string; value: number; position: number; responseTimeMs: number | null }>;
}

export interface ContributionStore {
  add(contribution: Contribution): Promise<number>;
}

export interface TextClassifier {
  classify(text: string, options: readonly string[]): Promise<number | null>;
}

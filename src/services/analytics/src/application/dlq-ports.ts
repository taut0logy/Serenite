import type { PendingEvent } from './ports.js';

export interface DlqMessage {
  seq: number;
  durable: string;
  originalSubject: string | null;
  reason: string;
  attempts: number | null;
  time: Date;
  data: Uint8Array;
}

export interface DlqPort {
  list(after: number, limit: number): Promise<{ messages: DlqMessage[]; next: number | null }>;
  get(seq: number): Promise<DlqMessage | null>;
  // false when the stream already holds this event id inside its dedup window
  republish(m: { subject: string; id: string; data: Uint8Array }): Promise<boolean>;
  remove(seq: number): Promise<void>;
}

export interface Auditor {
  run<T>(event: PendingEvent, work: () => Promise<T>): Promise<T>;
}

export interface WeekCounts {
  week: string;
  signUps: number | null;
  assessments: number | null;
  activeGroups: number | null;
  attendance: number | null;
  diaryWriters: number | null;
  risk: [number | null, number | null, number | null];
}

export interface OverviewReader {
  weekly(weeks: number): Promise<WeekCounts[]>;
}

export type AnalyticsErrorCode =
  | 'analytics.dlq_not_found'
  | 'analytics.dlq_unretryable'
  | 'analytics.dlq_not_retryable'
  | 'analytics.dlq_retry_too_soon';

export class AnalyticsError extends Error {
  constructor(readonly code: AnalyticsErrorCode) {
    super(code);
  }
}

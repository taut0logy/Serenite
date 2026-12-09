import { reassessDueAt } from '../domain/cadence.js';
import type { AssessmentReader, Clock } from './ports.js';

export interface ReassessmentStatus {
  hasAssessment: boolean;
  lastCompletedAt: Date | null;
  dueAt: Date | null;
  due: boolean;
}

export async function reassessmentStatus(
  deps: { reader: Pick<AssessmentReader, 'page'>; clock: Clock },
  userId: string,
): Promise<ReassessmentStatus> {
  const [latest] = await deps.reader.page(userId, 1);
  if (!latest) return { hasAssessment: false, lastCompletedAt: null, dueAt: null, due: false };
  const dueAt = reassessDueAt(latest.completedAt, latest.riskEscalated);
  return {
    hasAssessment: true,
    lastCompletedAt: latest.completedAt,
    dueAt,
    due: deps.clock() >= dueAt,
  };
}

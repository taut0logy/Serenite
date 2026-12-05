import { eligibility, type LatestAssessment } from '../domain/eligibility.js';
import type { Clock, EligibilitySource } from './ports.js';

export async function getEligibility(
  deps: { source: EligibilitySource; clock: Clock },
  userId: string,
): Promise<LatestAssessment | null> {
  const found = await deps.source.find(userId);
  return found && eligibility(found.latest, found.lastEscalatedAt, deps.clock());
}

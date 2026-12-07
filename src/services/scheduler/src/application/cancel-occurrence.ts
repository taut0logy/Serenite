import { sessionKeys } from '../domain/job-plan.js';
import type { JobStore } from './ports.js';

export const cancelOccurrence = (
  deps: { store: JobStore },
  e: { occurrenceId: string; version: number },
): Promise<void> => deps.store.cancel(sessionKeys(e.occurrenceId), e.version);

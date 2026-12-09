import type { AssessmentReader, AssessmentRow } from './ports.js';

export const listAssessments = (
  reader: Pick<AssessmentReader, 'latestPerInstrument'>,
  userId: string,
): Promise<AssessmentRow[]> => reader.latestPerInstrument(userId);

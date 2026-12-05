import type { AssessmentReader, AssessmentRow } from './ports.js';

export interface AssessmentPage {
  items: AssessmentRow[];
  nextSeq: number | null;
}

export async function listAssessments(
  reader: AssessmentReader,
  userId: string,
  limit: number,
  before?: number,
): Promise<AssessmentPage> {
  const rows = await reader.page(userId, limit + 1, before);
  const items = rows.slice(0, limit);
  return { items, nextSeq: rows.length > limit ? items[limit - 1]!.seq : null };
}

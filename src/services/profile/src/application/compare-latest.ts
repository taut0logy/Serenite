import { compareThetas, type DomainVerdict } from '../domain/comparison.js';
import type { AssessmentReader } from './ports.js';

export async function compareLatest(
  reader: Pick<AssessmentReader, 'page'>,
  userId: string,
): Promise<DomainVerdict[] | null> {
  const [current, previous] = await reader.page(userId, 2);
  return current && previous ? compareThetas(previous.thetas, current.thetas) : null;
}

import { responseQuality } from '@serenite/cat-engine';
import { PARAMETER_SET_ID, SCALES } from '@serenite/assessment-banks';
import { ITEMS } from '../domain/items.js';
import { SubmissionRejected } from '../domain/submission.js';
import type { Clock, ConsentStore, ContributionStore } from './ports.js';

export interface ContributeDeps {
  consents: ConsentStore;
  contributions: ContributionStore;
  clock: Clock;
}

export interface ContributionInput {
  respondentKey: string;
  parameterSetId: string;
  responses: Array<{ itemId: string; value: number; responseTimeMs?: number | undefined }>;
}

// The user id is only used for the consent check; nothing stored or logged carries it.
export async function contribute(
  deps: ContributeDeps,
  userId: string,
  input: ContributionInput,
): Promise<number> {
  const seen = new Set<string>();
  for (const r of input.responses) {
    const item = ITEMS.get(r.itemId);
    if (
      !item ||
      seen.has(r.itemId) ||
      !Number.isInteger(r.value) ||
      r.value < 0 ||
      r.value >= SCALES[item.scaleId]!.options.length
    ) {
      throw new SubmissionRejected('assessment.invalid_submission');
    }
    seen.add(r.itemId);
  }
  if (input.parameterSetId !== PARAMETER_SET_ID) return 0;
  if (!(await deps.consents.get(userId)).consented) return 0;
  const quality = responseQuality(
    input.responses.map((r) => ({
      itemId: r.itemId,
      a: 0,
      b: [],
      value: r.value,
      ...(r.responseTimeMs !== undefined && { responseTimeMs: r.responseTimeMs }),
    })),
  );
  if (quality.flagged) return 0;
  const day = deps.clock().toISOString().slice(0, 10);
  return deps.contributions.add({
    respondentKey: input.respondentKey,
    parameterSetId: input.parameterSetId,
    contributedOn: new Date(day),
    rows: input.responses.map((r, position) => ({
      itemId: r.itemId,
      value: r.value,
      position,
      responseTimeMs: r.responseTimeMs ?? null,
    })),
  });
}

import { detectRisk } from '@serenite/crisis';
import { ITEMS, optionLabels } from '../domain/items.js';
import { SubmissionRejected } from '../domain/submission.js';
import type { TextClassifier } from './ports.js';

export interface ClassifyDeps {
  classifier: TextClassifier;
}

export async function classifyText(
  deps: ClassifyDeps,
  itemId: string,
  text: string,
): Promise<{ optionIndex: number | null; riskDetected: boolean }> {
  const item = ITEMS.get(itemId);
  if (!item) throw new SubmissionRejected('assessment.invalid_submission');
  return {
    optionIndex: await deps.classifier.classify(text, optionLabels(item)),
    riskDetected: detectRisk(text),
  };
}

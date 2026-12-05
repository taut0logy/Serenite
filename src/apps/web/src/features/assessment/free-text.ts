import { detectRisk } from '@serenite/crisis';
import type { Action } from './assessment-machine';

export interface FreeTextDeps {
  classify: (
    itemId: string,
    text: string,
  ) => Promise<{ optionIndex: number | null; riskDetected: boolean }>;
  dispatch: (action: Action) => void;
  onError: (error: unknown) => void;
}

// The local risk check runs before any network call and its result is ORed with the server's.
export async function answerFreeText(
  { classify, dispatch, onError }: FreeTextDeps,
  itemId: string,
  text: string,
  ms: number,
): Promise<void> {
  if (detectRisk(text)) dispatch({ type: 'disclose' });
  let optionIndex: number | null = null;
  try {
    const result = await classify(itemId, text);
    if (result.riskDetected) dispatch({ type: 'disclose' });
    optionIndex = result.optionIndex;
  } catch (error) {
    onError(error);
  }
  dispatch({ type: 'answerFreeText', itemId, optionIndex, ms });
}

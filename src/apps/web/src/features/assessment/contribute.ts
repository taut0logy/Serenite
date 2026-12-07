import { PARAMETER_SET_ID, type Session } from '@serenite/assessment-banks';
import type { ContributionBody } from './results-api';
import { answeredSequence } from './submit-sitting';

const MAX_ITEMS = 150;
const MAX_MS = 3_600_000;

// Best effort: nothing here may reach the user or block the results.
export async function contribute(
  session: Session,
  consented: boolean,
  send: (body: ContributionBody) => Promise<unknown>,
): Promise<void> {
  if (!consented) return;
  try {
    const responses = answeredSequence(session)
      .slice(0, MAX_ITEMS)
      .map(({ itemId, value, ms }) => ({
        itemId,
        value,
        ...(ms !== undefined && { responseTimeMs: Math.min(Math.max(Math.round(ms), 0), MAX_MS) }),
      }));
    if (responses.length === 0) return;
    await send({ respondentKey: crypto.randomUUID(), parameterSetId: PARAMETER_SET_ID, responses });
  } catch {
    // swallowed on purpose
  }
}

import { ResearchConsentChanged } from '@serenite/contracts';
import { pending, type Clock, type ConsentState, type ResearchConsentStore } from './ports.js';

export interface ResearchConsentDeps {
  consents: ResearchConsentStore;
  clock: Clock;
}

export const getResearchConsent = (
  deps: ResearchConsentDeps,
  userId: string,
): Promise<ConsentState> => deps.consents.get(userId);

export function setResearchConsent(
  deps: ResearchConsentDeps,
  userId: string,
  consented: boolean,
): Promise<ConsentState> {
  const now = deps.clock();
  const event = pending(ResearchConsentChanged, {
    userId,
    consented,
    changedAt: now.toISOString(),
  });
  return deps.consents.set(userId, consented, now, event);
}

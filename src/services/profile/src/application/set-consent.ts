import { ConsentChanged } from '@serenite/contracts';
import { pending, type Clock, type ConsentState, type ConsentStore } from './ports.js';

export interface ConsentDeps {
  consents: ConsentStore;
  clock: Clock;
}

export const getConsent = (deps: ConsentDeps, userId: string): Promise<ConsentState> =>
  deps.consents.get(userId);

export function setConsent(
  deps: ConsentDeps,
  userId: string,
  consented: boolean,
): Promise<ConsentState> {
  const now = deps.clock();
  const event = pending(ConsentChanged, { userId, consented, changedAt: now.toISOString() });
  return deps.consents.set(userId, consented, now, event);
}

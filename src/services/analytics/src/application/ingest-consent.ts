import type { ResearchConsentChanged } from '@serenite/contracts';
import type { Deps, Event } from './ports.js';

export const ingestConsent = async (
  { store, pseudo }: Deps,
  e: Event<typeof ResearchConsentChanged>,
) => {
  const pid = pseudo.user(e.data.userId);
  if (await store.isPurged(pid)) return;
  await store.consent({ pid, consented: e.data.consented, version: e.aggregateVersion });
};

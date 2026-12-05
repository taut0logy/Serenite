import type { Clock, DraftStore } from './ports.js';

export interface DraftDeps {
  drafts: DraftStore;
  clock: Clock;
}

export const getDraft = (deps: DraftDeps, userId: string) => deps.drafts.get(userId);

export const saveDraft = (
  deps: DraftDeps,
  userId: string,
  draft: { sittingId: string; expectedVersion: number; blob: string },
): Promise<number> => deps.drafts.put(userId, draft, deps.clock());

export const deleteDraft = (deps: DraftDeps, userId: string) => deps.drafts.delete(userId);

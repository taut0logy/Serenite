import type { ProjectionStore, SupportStatus } from './ports.js';

export const projectSupport = (
  store: ProjectionStore,
  state: { memberId: string; threadId: string; status: SupportStatus; holderId?: string },
  version: number,
): Promise<void> =>
  store.applySupport(
    state.memberId,
    { threadId: state.threadId, status: state.status, holderId: state.holderId ?? null },
    version,
  );

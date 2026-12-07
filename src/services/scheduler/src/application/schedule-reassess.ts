import type { JobStore } from './ports.js';

export async function scheduleReassess(
  deps: { store: JobStore },
  s: { userId: string; reassessDueAt: string; completedAt: string },
): Promise<void> {
  await deps.store.upsert({
    key: `reassess:${s.userId}`,
    kind: 'reassess',
    dueAt: new Date(s.reassessDueAt),
    payload: { userId: s.userId, dueAt: s.reassessDueAt },
    version: Date.parse(s.completedAt),
    status: 'pending',
  });
}

import type { SupportDeps, SupportThread } from './ports.js';

const HOUR = 3_600_000;
const LEVEL_WORDS = ['concerned', 'urgent', 'emergency'] as const;

export type AgeBand = 'under_hour' | 'hours' | 'day_plus';

export const ageBand = (openedAt: Date, now: Date): AgeBand => {
  const age = now.getTime() - openedAt.getTime();
  return age < HOUR ? 'under_hour' : age < 24 * HOUR ? 'hours' : 'day_plus';
};

const levelWord = (t: SupportThread) =>
  t.reason === 'companion' && t.level !== null ? LEVEL_WORDS[t.level - 1] : undefined;

export async function queueHealth(deps: SupportDeps) {
  const { threads, unassigned } = await deps.support.health(200);
  const now = deps.clock();
  return {
    open: threads.map((t) => {
      const word = levelWord(t);
      return {
        id: t.id,
        ageBand: ageBand(t.openedAt, now),
        assigned: t.status === 'claimed',
        reason: t.reason,
        ...(word && { levelWord: word }),
      };
    }),
    unassigned,
  };
}

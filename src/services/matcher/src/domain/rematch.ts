import { alternatives } from '@serenite/matching';
import type { Trigger } from './triggers.js';

export const decideRematch = (input: {
  trigger: Trigger;
  held: boolean;
  openProposal: boolean;
  cooldownUntil: Date | null;
  now: Date;
  currentScore: number;
  ranked: { id: string; score: number }[];
  margin: number;
}): { alternatives: { id: string; score: number }[] } | null => {
  const { held, openProposal, cooldownUntil, now } = input;
  if (held || openProposal || (cooldownUntil !== null && cooldownUntil > now)) return null;
  const best = alternatives(input.currentScore, input.ranked, input.margin);
  return best.length > 0 ? { alternatives: best } : null;
};

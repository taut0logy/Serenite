import { distance } from '@serenite/matching';

export type Trigger = 'assessment' | 'group_small' | 'facilitator_missing';

const DAY_MS = 86_400_000;

export const triggerFor = (
  m: { basisBand: string; basisVector: number[]; band: string; vector: number[] },
  shift: number,
): 'assessment' | null =>
  m.band !== m.basisBand || distance(m.basisVector, m.vector) > shift ? 'assessment' : null;

export const smallGroup = (
  g: { reachedFloor: boolean; memberCount: number },
  floor: number,
): boolean => g.reachedFloor && g.memberCount >= 1 && g.memberCount < floor;

export const facilitatorMissing = (
  g: { requiresLead: boolean; facilitatorMissingSince: Date | null },
  now: Date,
  graceDays: number,
): boolean =>
  g.requiresLead &&
  g.facilitatorMissingSince !== null &&
  now.getTime() - g.facilitatorMissingSince.getTime() > graceDays * DAY_MS;

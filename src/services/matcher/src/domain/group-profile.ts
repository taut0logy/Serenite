import { blend, centroid } from '@serenite/matching';

export const groupProfile = (
  seed: number[],
  memberVectors: number[][],
  memberCount: number,
): number[] => blend(seed, centroid(memberVectors), memberCount);

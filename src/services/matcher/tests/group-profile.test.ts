import { expect, test } from 'vitest';
import { groupProfile } from '../src/domain/group-profile.js';

const seed = [2, 0, 0, 0, 0, 0];

test('groupProfile: no members is the seed; 5 members is the centroid; members without profiles count but do not pull', () => {
  expect(groupProfile(seed, [], 0)).toEqual(seed);
  expect(
    groupProfile(
      seed,
      Array.from({ length: 5 }, () => [0, 4, 0, 0, 0, 0]),
      5,
    ),
  ).toEqual([0, 4, 0, 0, 0, 0]);
  expect(groupProfile(seed, [[0, 4, 0, 0, 0, 0]], 2)).toEqual([1.2, 1.6, 0, 0, 0, 0]);
  expect(groupProfile(seed, [], 5)).toEqual(seed);
});

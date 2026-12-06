import { DOMAINS, GROUP_POLICY } from '@serenite/assessment-banks';
import { rankGroups } from '@serenite/matching';
import { groupProfile } from '../domain/group-profile.js';
import type { RecommendationCandidate, UserProfileRow } from './ports.js';

// Groups the user is not in, eligible and best first; recommendations and rematch share it.
export function rankFor(
  user: UserProfileRow,
  mine: ReadonlySet<string>,
  groups: RecommendationCandidate[],
) {
  const candidates = groups
    .filter((c) => !mine.has(c.group.groupId))
    .map((c) => ({
      id: c.group.groupId,
      facts: {
        minLevel: c.group.minBand,
        maxLevel: c.group.maxBand,
        capacity: c.group.capacity,
        memberCount: c.memberCount,
        hasLead: c.group.facilitatorId !== null,
      },
      profile: groupProfile(c.group.seed, c.memberVectors, c.memberCount),
    }));
  // An alternative can replace one seat, so a full member still gets proposals.
  const groupCount = Math.max(0, mine.size - 1);
  const member = { level: user.band, blocked: false, groupCount, isMember: false };
  return rankGroups(member, user.vector, candidates, { policy: GROUP_POLICY, dims: DOMAINS });
}

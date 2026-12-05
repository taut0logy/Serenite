export interface PlacementPolicy {
  levels: readonly string[];
  leadRequiredFrom: string;
  maxGroups: number;
}
export interface MemberFacts {
  level: string;
  blocked: boolean;
  groupCount: number;
  isMember: boolean;
}
export interface GroupFacts {
  minLevel: string;
  maxLevel: string;
  capacity: number;
  memberCount: number;
  hasLead: boolean;
}
export type Ineligibility =
  'blocked' | 'already_member' | 'member_limit' | 'level_out_of_range' | 'lead_required' | 'full';

function rank(level: string, policy: PlacementPolicy): number {
  const r = policy.levels.indexOf(level);
  if (r < 0) throw new RangeError(`unknown level: ${level}`);
  return r;
}

export const requiresLead = (
  group: Pick<GroupFacts, 'maxLevel'>,
  policy: PlacementPolicy,
): boolean => rank(group.maxLevel, policy) >= rank(policy.leadRequiredFrom, policy);

export function checkEligibility(
  member: MemberFacts,
  group: GroupFacts,
  policy: PlacementPolicy,
): Ineligibility | null {
  const level = rank(member.level, policy);
  if (member.blocked) return 'blocked';
  if (member.isMember) return 'already_member';
  if (member.groupCount >= policy.maxGroups) return 'member_limit';
  if (level < rank(group.minLevel, policy) || level > rank(group.maxLevel, policy))
    return 'level_out_of_range';
  if (requiresLead(group, policy) && !group.hasLead) return 'lead_required';
  return group.memberCount >= group.capacity ? 'full' : null;
}

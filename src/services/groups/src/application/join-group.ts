import { GROUP_POLICY } from '@serenite/assessment-banks';
import { checkEligibility } from '@serenite/matching';
import { GroupError, type JoinDeps } from './ports.js';

export async function joinGroup(
  deps: JoinDeps,
  userId: string,
  groupId: string,
  opts: { replacing?: string; placement?: 'direct' | 'rematch' } = {},
) {
  const { replacing, placement = 'direct' } = opts;
  const snapshot = await deps.eligibility.get(userId);
  if (!snapshot) throw new GroupError('eligibility.assessment_required');
  const joined = await deps.memberships.join({
    id: deps.newId(),
    userId,
    groupId,
    ...(replacing ? { replacing } : {}),
    placement,
    now: deps.clock(),
    snapshot,
    decide: ({ groupCount, isMember, leadsGroup, group }) =>
      leadsGroup
        ? 'leads_group'
        : checkEligibility(
            {
              level: snapshot.overallSeverity,
              blocked: snapshot.riskEscalated,
              groupCount,
              isMember,
            },
            group,
            GROUP_POLICY,
          ),
  });
  return { membershipId: joined.id, groupId, joinedAt: joined.joinedAt };
}

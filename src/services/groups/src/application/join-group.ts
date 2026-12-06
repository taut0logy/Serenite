import { GROUP_POLICY } from '@serenite/assessment-banks';
import { checkEligibility } from '@serenite/matching';
import { GroupError, type JoinDeps } from './ports.js';

export async function joinGroup(
  deps: JoinDeps,
  userId: string,
  groupId: string,
  replacing?: string,
) {
  const snapshot = await deps.eligibility.get(userId);
  if (!snapshot) throw new GroupError('eligibility.assessment_required');
  const joined = await deps.memberships.join({
    id: deps.newId(),
    userId,
    groupId,
    ...(replacing ? { replacing } : {}),
    now: deps.clock(),
    snapshot,
    decide: ({ groupCount, isMember, group }) =>
      checkEligibility(
        { level: snapshot.overallSeverity, blocked: snapshot.riskEscalated, groupCount, isMember },
        group,
        GROUP_POLICY,
      ),
  });
  return { membershipId: joined.id, groupId, joinedAt: joined.joinedAt };
}

import { GROUP_POLICY } from '@serenite/assessment-banks';
import { checkEligibility } from '@serenite/matching';
import { moveRefusal } from '../domain/move-rules.js';
import { GroupError, type JoinDeps, type PendingEvent } from './ports.js';

export async function joinGroup(
  deps: JoinDeps,
  userId: string,
  groupId: string,
  opts: {
    replacing?: string;
    placement?: 'direct' | 'rematch';
    admin?: { audit: PendingEvent[] };
  } = {},
) {
  const { replacing, placement = 'direct', admin } = opts;
  const snapshot = await deps.eligibility.get(userId);
  if (!snapshot) throw new GroupError('eligibility.assessment_required');
  const joined = await deps.memberships.join({
    id: deps.newId(),
    userId,
    groupId,
    ...(replacing ? { replacing } : {}),
    placement,
    ...(admin ? { admin } : {}),
    now: deps.clock(),
    snapshot,
    decide: ({ groupCount, isMember, leadsGroup, group, waitlist }) => {
      const refusal = leadsGroup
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
          );
      return admin ? moveRefusal(refusal, waitlist) : refusal;
    },
  });
  return { membershipId: joined.id, groupId, joinedAt: joined.joinedAt };
}

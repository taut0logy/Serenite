import { GROUP_POLICY, type Domain } from '@serenite/assessment-banks';
import { RematchProposed } from '@serenite/contracts';
import { matchScore, requiresLead } from '@serenite/matching';
import type { MatcherConfig } from '../config.js';
import { groupProfile } from '../domain/group-profile.js';
import { decideRematch } from '../domain/rematch.js';
import { riskHeld } from '../domain/risk-hold.js';
import { facilitatorMissing, smallGroup, triggerFor, type Trigger } from '../domain/triggers.js';
import { pending, type RecommendationSource, type RematchStore } from './ports.js';
import { rankFor } from './rank-for.js';

export interface EvaluateDeps {
  source: RecommendationSource;
  rematch: RematchStore;
  config: MatcherConfig;
  newId: () => string;
}

// Proposes at most one placement change; the caller holds the user's lock when it can.
export async function evaluateRematch(
  deps: EvaluateDeps,
  userId: string,
  now: Date,
  triggers: Trigger[],
): Promise<void> {
  const { config } = deps;
  const user = await deps.source.user(userId);
  if (!user) return;
  const [memberships, groups, openProposal] = await Promise.all([
    deps.rematch.memberships(userId),
    deps.source.activeGroups(),
    deps.rematch.hasOpen(userId),
  ]);
  const held = riskHeld(user, now, config.riskHoldDays);
  const ranked = rankFor(user, new Set(memberships.map((m) => m.groupId)), groups);
  for (const { groupId, basis } of memberships) {
    const current = groups.find((c) => c.group.groupId === groupId);
    if (!current) continue;
    const { group } = current;
    const checks: Array<[Trigger, boolean]> = [
      [
        'assessment',
        triggerFor(
          {
            basisBand: basis.band,
            basisVector: basis.vector,
            band: user.band,
            vector: user.vector,
          },
          config.rematchThetaShift,
        ) !== null,
      ],
      [
        'group_small',
        smallGroup(
          { reachedFloor: group.reachedFloor, memberCount: current.memberCount },
          config.groupViabilityFloor,
        ),
      ],
      [
        'facilitator_missing',
        facilitatorMissing(
          {
            requiresLead: requiresLead({ maxLevel: group.maxBand }, GROUP_POLICY),
            facilitatorMissingSince: group.facilitatorMissingSince,
          },
          now,
          config.facilitatorGraceDays,
        ),
      ],
    ];
    for (const [trigger, fires] of checks) {
      if (!fires || !triggers.includes(trigger)) continue;
      const decision = decideRematch({
        trigger,
        held,
        openProposal,
        cooldownUntil: await deps.rematch.cooldownUntil(userId, trigger),
        now,
        // Includes the user's own vector in the group's centroid.
        currentScore: matchScore(
          user.vector,
          groupProfile(group.seed, current.memberVectors, current.memberCount),
        ),
        ranked,
        margin: config.rematchMargin,
      });
      if (!decision) continue;
      const id = deps.newId();
      const best = ranked.find((r) => r.id === decision.alternatives[0]!.id)!;
      const event = pending(RematchProposed, {
        proposalId: id,
        userId,
        currentGroupId: groupId,
        trigger,
        alternatives: decision.alternatives.map((a) => ({ groupId: a.id, score: a.score })),
        domains: best.reasons as Domain[],
        proposedAt: now.toISOString(),
      });
      if (
        await deps.rematch.propose(
          { id, userId, currentGroupId: groupId, trigger, createdAt: now },
          [event],
        )
      )
        return;
    }
  }
}

import { DOMAINS, GROUP_POLICY, type Domain } from '@serenite/assessment-banks';
import { rankGroups } from '@serenite/matching';
import { groupProfile } from '../domain/group-profile.js';
import { riskHeld } from '../domain/risk-hold.js';
import type { Clock, RecommendationSource } from './ports.js';

export interface RecommendDeps {
  source: RecommendationSource;
  clock: Clock;
  riskHoldDays: number;
}

export interface Recommendations {
  status: 'ok' | 'no_assessment' | 'paused' | 'limit_reached';
  items: Array<{ groupId: string; score: number; reasons: Domain[] }>;
}

const TOP = 5;

export async function recommend(deps: RecommendDeps, userId: string): Promise<Recommendations> {
  const none = (status: Recommendations['status']): Recommendations => ({ status, items: [] });
  const user = await deps.source.user(userId);
  if (!user) return none('no_assessment');
  if (riskHeld(user, deps.clock(), deps.riskHoldDays)) return none('paused');
  const mine = new Set(await deps.source.activeGroupIds(userId));
  if (mine.size >= GROUP_POLICY.maxGroups) return none('limit_reached');
  const candidates = (await deps.source.activeGroups())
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
  const member = { level: user.band, blocked: false, groupCount: mine.size, isMember: false };
  const ranked = rankGroups(member, user.vector, candidates, {
    policy: GROUP_POLICY,
    dims: DOMAINS,
  });
  return {
    status: 'ok',
    items: ranked
      .slice(0, TOP)
      .map((r) => ({ groupId: r.id, score: r.score, reasons: r.reasons as Domain[] })),
  };
}

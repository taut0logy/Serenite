import { GROUP_POLICY } from '@serenite/assessment-banks';
import { JOIN_TOKEN_TTL_SECONDS, JoinTokenClaims } from '@serenite/contracts';
import { requiresLead } from '@serenite/matching';
import { displayName } from '../domain/display-name.js';
import { tokenRefusal } from '../domain/token-window.js';
import {
  EligibilityUnavailableError,
  GroupError,
  type Actor,
  type Group,
  type JoinTokenDeps,
} from './ports.js';

type Role = JoinTokenClaims['role'];

// Not-a-member looks the same as a missing session.
async function admit(deps: JoinTokenDeps, actor: Actor, group: Group): Promise<Role> {
  if (group.facilitatorId === actor.userId) return 'facilitator';
  if (!(await deps.memberships.isActive(actor.userId, group.id))) {
    throw new GroupError('occurrence.not_found');
  }
  const snapshot = await deps.eligibility.get(actor.userId).catch((err: unknown) => {
    throw err instanceof EligibilityUnavailableError
      ? new GroupError('eligibility.unavailable')
      : err;
  });
  if (!snapshot) throw new GroupError('eligibility.assessment_required');
  if (snapshot.riskEscalated) throw new GroupError('eligibility.risk_escalated');
  if (requiresLead({ maxLevel: group.maxBand }, GROUP_POLICY) && !group.facilitatorId) {
    throw new GroupError('group.facilitator_required');
  }
  return 'participant';
}

export async function mintJoinToken(
  deps: JoinTokenDeps,
  actor: Actor,
  occurrenceId: string,
): Promise<{ token: string; expiresAt: string; role: Role }> {
  const o = await deps.occurrences.get(occurrenceId);
  const group = o && (await deps.groups.get(o.groupId));
  if (!o || !group || group.status !== 'active') throw new GroupError('occurrence.not_found');
  const role = await admit(deps, actor, group);
  const now = deps.clock();
  const refusal = tokenRefusal(o, now);
  if (refusal) throw new GroupError(refusal);
  const iat = Math.floor(now.getTime() / 1000);
  const claims = JoinTokenClaims.parse({
    iss: 'groups',
    aud: 'meet',
    sub: actor.userId,
    jti: deps.newId(),
    iat,
    exp: iat + JOIN_TOKEN_TTL_SECONDS,
    occ: o.id,
    grp: group.id,
    name: displayName(await deps.directory.name(actor.userId)),
    role,
    waitingRoom: 'everyone',
    capacity: group.capacity,
    starts: Math.floor(o.startsAt.getTime() / 1000),
    ends: Math.floor(o.endsAt.getTime() / 1000),
    hosted: group.facilitatorId !== null,
  });
  await deps.issuing(actor.userId, async (log) => {
    if (await log.activeElsewhere(actor.userId, o, now)) throw new GroupError('occurrence.overlap');
    await log.record({ jti: claims.jti, userId: actor.userId, occurrenceId: o.id, issuedAt: now });
  });
  return {
    token: await deps.signer.sign(claims),
    expiresAt: new Date(claims.exp * 1000).toISOString(),
    role,
  };
}

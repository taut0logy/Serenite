import type { EventEnvelope, MembershipJoined, MembershipLeft } from '@serenite/contracts';
import type { z } from 'zod';
import { basisOnJoin } from '../domain/basis.js';
import { reachFloor } from './project-group.js';
import type { Evaluate, Projections } from './ports.js';

type Joined = EventEnvelope<z.infer<typeof MembershipJoined.data>>;
type Left = EventEnvelope<z.infer<typeof MembershipLeft.data>>;

export async function projectJoined(p: Projections, event: Joined, floor: number): Promise<void> {
  const { data } = event;
  await p.lockUser(data.userId);
  if (await p.isPurged(data.userId)) return;
  await p.lockGroup(data.groupId);
  const current = await p.membership(data.groupId, data.userId);
  if (current && event.aggregateVersion <= current.version) return;
  const latest = await p.user(data.userId);
  const basis = basisOnJoin(latest, {
    assessmentCompletedAt: new Date(data.assessmentCompletedAt),
  });
  await p.saveMembership({
    groupId: data.groupId,
    userId: data.userId,
    active: true,
    joinedAt: new Date(data.joinedAt),
    version: event.aggregateVersion,
    basisAssessmentId: data.assessmentId,
    basis: basis === 'pending' ? null : basis,
  });
  await reachFloor(p, data.groupId, floor);
}

export async function projectLeft(p: Projections, event: Left, evaluate: Evaluate): Promise<void> {
  const { data } = event;
  await p.lockUser(data.userId);
  const purged = await p.isPurged(data.userId);
  await p.lockGroup(data.groupId);
  const current = await p.membership(data.groupId, data.userId);
  if (!purged) {
    if (current && event.aggregateVersion <= current.version) return;
    await p.saveMembership({
      joinedAt: new Date(data.leftAt),
      basisAssessmentId: null,
      basis: null,
      ...current,
      groupId: data.groupId,
      userId: data.userId,
      active: false,
      version: event.aggregateVersion,
    });
  }
  for (const userId of await p.activeMembers(data.groupId)) await evaluate(userId, ['group_small']);
}

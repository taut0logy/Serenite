import type { MembershipJoined, MembershipLeft } from '@serenite/contracts';
import { utcDay } from '../domain/days.js';
import type { Deps, Event } from './ports.js';

export const ingestJoined = async ({ store, pseudo }: Deps, e: Event<typeof MembershipJoined>) => {
  const pid = pseudo.user(e.data.userId);
  if (await store.isPurged(pid)) return;
  await store.membershipJoined({
    pid,
    groupId: e.data.groupId,
    joinedDay: utcDay(e.data.joinedAt),
    placement: e.data.placement ?? 'unknown',
    policyVersion: e.data.policyVersion ?? 'unknown',
    version: e.aggregateVersion,
  });
};

export const ingestLeft = async ({ store, pseudo }: Deps, e: Event<typeof MembershipLeft>) => {
  const pid = pseudo.user(e.data.userId);
  if (await store.isPurged(pid)) return;
  const known = await store.membershipLeft({
    pid,
    groupId: e.data.groupId,
    leftDay: utcDay(e.data.leftAt),
    reason: e.data.reason,
    version: e.aggregateVersion,
  });
  // The left durable can run ahead of the joined one on replay; redelivery waits for the join.
  if (!known) throw new Error('analytics.membership_not_joined');
};

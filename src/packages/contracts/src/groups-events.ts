import { z } from 'zod';
import { defineEvent } from './events.js';

const id = z.string().min(1);
const at = z.iso.datetime();
const band = z.enum(['MINIMAL', 'MILD', 'MODERATE', 'SEVERE']);

const groups = <T>(aggregate: string, name: string, data: z.ZodType<T>) =>
  defineEvent({ service: 'groups', aggregate, name, version: 1, data });

export const GroupChanged = groups(
  'group',
  'changed',
  z.object({
    groupId: id,
    status: z.enum(['active', 'archived']),
    seed: z.record(z.string(), z.number()),
    minBand: band,
    maxBand: band,
    capacity: z.number().int().min(3).max(12),
    facilitatorId: z.string().nullable(),
    facilitatorMissingSince: at.nullable(),
  }),
);

export const MembershipJoined = groups(
  'membership',
  'joined',
  z.object({
    groupId: id,
    userId: id,
    joinedAt: at,
    assessmentId: id,
    assessmentCompletedAt: at,
    placement: z.enum(['direct', 'rematch']).optional(),
    policyVersion: z.string().min(1).max(32).optional(),
    byAdmin: z.literal(true).optional(),
  }),
);

export const MembershipLeft = groups(
  'membership',
  'left',
  z.object({
    groupId: id,
    userId: id,
    leftAt: at,
    reason: z.enum(['left', 'rematched', 'group_archived', 'deleted']),
    byAdmin: z.literal(true).optional(),
  }),
);

const occurrence = z.object({ occurrenceId: id, groupId: id, startsAt: at, endsAt: at });

export const OccurrenceScheduled = groups('occurrence', 'scheduled', occurrence);
export const OccurrenceRescheduled = groups('occurrence', 'rescheduled', occurrence);
export const OccurrenceCancelled = groups(
  'occurrence',
  'cancelled',
  z.object({ occurrenceId: id, groupId: id, startsAt: at }),
);

// Strict: a text field here would be a privacy change and needs a new version.
export const SupportOpened = groups(
  'support',
  'opened',
  z.strictObject({ threadId: id, memberId: id, openedAt: at }),
);

export const SupportClosed = groups(
  'support',
  'closed',
  z.strictObject({ threadId: id, memberId: id, closedAt: at }),
);

export const SupportClaimed = groups(
  'support',
  'claimed',
  z.strictObject({ threadId: id, memberId: id, responderId: id, claimedAt: at }),
);

export const SupportMessage = groups(
  'support',
  'message',
  z.strictObject({ threadId: id, memberId: id, messageId: id, senderId: id, sentAt: at }),
);

export const RematchResolved = groups(
  'rematch',
  'resolved',
  z.object({
    proposalId: id,
    userId: id,
    outcome: z.enum(['accepted', 'dismissed', 'withdrawn']),
    groupId: z.string().nullable(),
    resolvedAt: at,
  }),
);

export const GroupsUserPurged = groups('user', 'purged', z.object({ userId: id }));

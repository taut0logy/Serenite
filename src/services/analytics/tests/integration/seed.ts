import { randomBytes } from 'node:crypto';
import {
  AssessmentSummary,
  AttendanceRecorded,
  DiaryEntrySaved,
  RiskFlagged,
  GroupChanged,
  MeetingEnded,
  MeetingStarted,
  MembershipJoined,
  MembershipLeft,
  OccurrenceCancelled,
  OccurrenceRescheduled,
  OccurrenceScheduled,
  RematchResolved,
  ResearchConsentChanged,
  UserCreated,
} from '@serenite/contracts';
import { waitFor, type Harness } from './harness.js';

export interface Ids {
  user: string;
  assessment: string;
  proposal: string;
  attendance: string;
  group: string;
  occurrence: string;
}

export const newIds = (): Ids => {
  const tag = randomBytes(6).toString('hex');
  return {
    user: `user-${tag}`,
    assessment: `assess-${tag}`,
    proposal: `prop-${tag}`,
    attendance: `attend-${tag}`,
    group: `group-${tag}`,
    occurrence: `occ-${tag}`,
  };
};

const T = '2026-03-01T20:30:00.000Z';

export async function seedEveryType(h: Harness, i: Ids): Promise<void> {
  await h.send(UserCreated, {
    subject: i.user,
    aggregateVersion: 1,
    data: { userId: i.user, createdAt: T },
  });
  await h.send(ResearchConsentChanged, {
    subject: i.user,
    aggregateVersion: 1,
    data: { userId: i.user, consented: true, changedAt: T },
  });
  await h.send(AssessmentSummary, {
    subject: i.user,
    aggregateVersion: 1,
    data: {
      userId: i.user,
      assessmentId: i.assessment,
      completedAt: T,
      overallSeverity: 'MODERATE',
      riskFlag: true,
      riskEscalated: true,
      reassessDueAt: '2026-04-01T00:00:00.000Z',
    },
  });
  await h.send(GroupChanged, {
    subject: i.group,
    aggregateVersion: 1,
    data: {
      groupId: i.group,
      status: 'active',
      seed: {},
      minBand: 'MILD',
      maxBand: 'SEVERE',
      capacity: 8,
      facilitatorId: null,
      facilitatorMissingSince: null,
    },
  });
  await h.send(MembershipJoined, {
    subject: i.group,
    aggregateVersion: 1,
    data: {
      groupId: i.group,
      userId: i.user,
      joinedAt: T,
      assessmentId: i.assessment,
      assessmentCompletedAt: T,
    },
  });
  const slot = { occurrenceId: i.occurrence, groupId: i.group, startsAt: T, endsAt: T };
  await h.send(OccurrenceScheduled, { subject: i.occurrence, aggregateVersion: 1, data: slot });
  await h.send(OccurrenceRescheduled, { subject: i.occurrence, aggregateVersion: 2, data: slot });
  await h.send(OccurrenceCancelled, {
    subject: i.occurrence,
    aggregateVersion: 3,
    data: { occurrenceId: i.occurrence, groupId: i.group, startsAt: T },
  });
  await h.send(MeetingStarted, {
    subject: i.occurrence,
    aggregateVersion: 1,
    data: { occurrenceId: i.occurrence, groupId: i.group, startedAt: T },
  });
  await h.send(MeetingEnded, {
    subject: i.occurrence,
    aggregateVersion: 2,
    data: { occurrenceId: i.occurrence, groupId: i.group, endedAt: T, reason: 'time_up' },
  });
  await h.send(AttendanceRecorded, {
    subject: i.occurrence,
    aggregateVersion: 1,
    data: {
      attendanceId: i.attendance,
      occurrenceId: i.occurrence,
      groupId: i.group,
      userId: i.user,
      role: 'participant',
      joinedAt: T,
      leftAt: null,
    },
  });
  await h.send(RematchResolved, {
    subject: i.user,
    aggregateVersion: 1,
    data: {
      proposalId: i.proposal,
      userId: i.user,
      outcome: 'accepted',
      groupId: null,
      resolvedAt: T,
    },
  });
  await h.send(DiaryEntrySaved, {
    subject: i.user,
    aggregateVersion: 1,
    data: { userId: i.user, day: '2026-03-01' },
  });
  await h.send(RiskFlagged, {
    subject: i.user,
    aggregateVersion: 1,
    data: { userId: i.user, level: 2, at: T },
  });
  await waitFor(async () => (await h.count('membership_fact')) === 1);
  await h.send(MembershipLeft, {
    subject: i.group,
    aggregateVersion: 2,
    data: { groupId: i.group, userId: i.user, leftAt: T, reason: 'left' },
  });
  await waitFor(
    async () =>
      (await h.count('member')) === 1 &&
      (await h.count('consent')) === 1 &&
      (await h.count('assessment_fact')) === 1 &&
      (await h.count('group_dim')) === 1 &&
      (await h.count('membership_fact', 'left_day is not null')) === 1 &&
      (await h.count(
        'occurrence_dim',
        "status = 'ended' and started_at is not null and version = 3",
      )) === 1 &&
      (await h.count('attendance_fact')) === 1 &&
      (await h.count('rematch_fact')) === 1 &&
      (await h.count('diary_fact')) === 1 &&
      (await h.count('companion_risk_fact')) === 1,
  );
}

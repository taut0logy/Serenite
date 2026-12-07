import {
  EmailRequested,
  SessionRevoked,
  UserDeleted,
  UserRegistered,
  UserRolesChanged,
  UserUpdated,
} from './auth-events.js';
import {
  GroupChanged,
  MembershipJoined,
  MembershipLeft,
  OccurrenceCancelled,
  OccurrenceRescheduled,
  OccurrenceScheduled,
  RematchResolved,
  SupportClaimed,
  SupportClosed,
  SupportMessage,
  SupportOpened,
} from './groups-events.js';
import { RematchProposed } from './matcher-events.js';
import { NotificationCreated } from './notify-events.js';
import { AttendanceRecorded, MeetingEnded, MeetingStarted } from './meet-events.js';
import {
  AssessmentCompleted,
  AssessmentSummary,
  ConsentChanged,
  RiskEscalated,
} from './profile-events.js';
import { OccurrencesTick, ReminderDue, RematchTick } from './scheduler-events.js';

export const SERVICE_NAMES = [
  'auth',
  'profile',
  'groups',
  'matcher',
  'meet',
  'scheduler',
  'social',
  'analytics',
  'realtime',
  'notify',
] as const;

export type ServiceName = (typeof SERVICE_NAMES)[number];

// durable pins the consumer name: NATS cannot wildcard a name prefix, so
// without it any reader of a stream could pull from another service's consumer.
// subscribe lists core (non-durable) subscriptions.
export interface ServicePolicy {
  publish: string[];
  subscribe: string[];
  consume: Array<{ stream: string; filter: string; durable: string; fromNow?: true }>;
}

// each service subscribes only to its own inbox, so it cannot read others' pull replies
export const inboxPrefix = (service: ServiceName): string => `_INBOX_${service}`;

// every service keeps a session denylist, so every service hears revocations
const own = (service: ServiceName): ServicePolicy => ({
  publish: [`${service}.>`],
  subscribe: [SessionRevoked.type],
  consume: [],
});

export const SERVICE_POLICY: Record<ServiceName, ServicePolicy> = {
  auth: own('auth'),
  profile: {
    ...own('profile'),
    consume: [{ stream: 'AUTH', filter: UserDeleted.type, durable: 'profile-user-deleted' }],
  },
  groups: {
    ...own('groups'),
    consume: [
      { stream: 'PROFILE', filter: RiskEscalated.type, durable: 'groups-risk' },
      { stream: 'AUTH', filter: UserRegistered.type, durable: 'groups-user-registered' },
      { stream: 'AUTH', filter: UserUpdated.type, durable: 'groups-user-updated' },
      { stream: 'AUTH', filter: UserRolesChanged.type, durable: 'groups-roles-changed' },
      { stream: 'AUTH', filter: UserDeleted.type, durable: 'groups-user-deleted' },
      { stream: 'SCHEDULER', filter: OccurrencesTick.type, durable: 'groups-occurrence-tick' },
      { stream: 'MATCHER', filter: RematchProposed.type, durable: 'groups-rematch-proposed' },
      { stream: 'MEET', filter: MeetingStarted.type, durable: 'groups-meeting-started' },
      { stream: 'MEET', filter: MeetingEnded.type, durable: 'groups-meeting-ended' },
      { stream: 'MEET', filter: AttendanceRecorded.type, durable: 'groups-attendance' },
    ],
  },
  matcher: {
    ...own('matcher'),
    consume: [
      { stream: 'PROFILE', filter: AssessmentCompleted.type, durable: 'matcher-assessments' },
      { stream: 'GROUPS', filter: GroupChanged.type, durable: 'matcher-group-changed' },
      { stream: 'GROUPS', filter: MembershipJoined.type, durable: 'matcher-member-joined' },
      { stream: 'GROUPS', filter: MembershipLeft.type, durable: 'matcher-member-left' },
      { stream: 'GROUPS', filter: RematchResolved.type, durable: 'matcher-rematch-resolved' },
      { stream: 'SCHEDULER', filter: RematchTick.type, durable: 'matcher-rematch-tick' },
      { stream: 'AUTH', filter: UserDeleted.type, durable: 'matcher-user-deleted' },
    ],
  },
  meet: {
    ...own('meet'),
    consume: [
      { stream: 'GROUPS', filter: MembershipLeft.type, durable: 'meet-member-left', fromNow: true },
      { stream: 'GROUPS', filter: GroupChanged.type, durable: 'meet-group-changed', fromNow: true },
      {
        stream: 'GROUPS',
        filter: SupportOpened.type,
        durable: 'meet-support-opened',
        fromNow: true,
      },
      { stream: 'AUTH', filter: UserDeleted.type, durable: 'meet-user-deleted', fromNow: true },
    ],
  },
  scheduler: {
    ...own('scheduler'),
    consume: [
      { stream: 'PROFILE', filter: AssessmentSummary.type, durable: 'scheduler-summary' },
      {
        stream: 'GROUPS',
        filter: OccurrenceScheduled.type,
        durable: 'scheduler-occurrence-scheduled',
      },
      {
        stream: 'GROUPS',
        filter: OccurrenceRescheduled.type,
        durable: 'scheduler-occurrence-rescheduled',
      },
      {
        stream: 'GROUPS',
        filter: OccurrenceCancelled.type,
        durable: 'scheduler-occurrence-cancelled',
      },
      { stream: 'AUTH', filter: UserDeleted.type, durable: 'scheduler-user-deleted' },
    ],
  },
  social: own('social'),
  // summary only: full assessments stay with profile and matcher
  analytics: {
    ...own('analytics'),
    consume: [
      { stream: 'PROFILE', filter: AssessmentSummary.type, durable: 'analytics-summary' },
      { stream: 'PROFILE', filter: ConsentChanged.type, durable: 'analytics-consent' },
    ],
  },
  realtime: {
    ...own('realtime'),
    subscribe: [SessionRevoked.type, UserDeleted.type, NotificationCreated.type],
  },
  notify: {
    ...own('notify'),
    consume: [
      { stream: 'AUTH_EMAIL', filter: EmailRequested.type, durable: 'notify-auth-email' },
      { stream: 'AUTH', filter: UserRegistered.type, durable: 'notify-user-registered' },
      { stream: 'AUTH', filter: UserUpdated.type, durable: 'notify-user-updated' },
      { stream: 'AUTH', filter: UserRolesChanged.type, durable: 'notify-roles-changed' },
      { stream: 'AUTH', filter: UserDeleted.type, durable: 'notify-user-deleted' },
      { stream: 'GROUPS', filter: MembershipJoined.type, durable: 'notify-member-joined' },
      { stream: 'GROUPS', filter: MembershipLeft.type, durable: 'notify-member-left' },
      { stream: 'GROUPS', filter: GroupChanged.type, durable: 'notify-group-changed' },
      {
        stream: 'GROUPS',
        filter: SupportOpened.type,
        durable: 'notify-support-opened',
        fromNow: true,
      },
      {
        stream: 'GROUPS',
        filter: SupportClaimed.type,
        durable: 'notify-support-claimed',
        fromNow: true,
      },
      { stream: 'GROUPS', filter: SupportClosed.type, durable: 'notify-support-closed' },
      {
        stream: 'GROUPS',
        filter: SupportMessage.type,
        durable: 'notify-support-message',
        fromNow: true,
      },
      {
        stream: 'SCHEDULER',
        filter: ReminderDue.type,
        durable: 'notify-reminder-due',
        fromNow: true,
      },
      {
        stream: 'MEET',
        filter: MeetingStarted.type,
        durable: 'notify-meeting-started',
        fromNow: true,
      },
      {
        stream: 'MATCHER',
        filter: RematchProposed.type,
        durable: 'notify-rematch-proposed',
        fromNow: true,
      },
    ],
  },
};

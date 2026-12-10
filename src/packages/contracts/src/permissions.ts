import {
  AnalyticsAdminAction,
  AssistantAdminAction,
  GroupsAdminAction,
  NotifyAdminAction,
  ProfileAdminAction,
} from './admin-events.js';
import { RiskFlagged } from './assistant-events.js';
import { DiaryEntrySaved } from './diary-events.js';
import {
  EmailRequested,
  SessionRevoked,
  UserCreated,
  UserDeleted,
  UserRegistered,
  UserRestored,
  UserRolesChanged,
  UserSuspended,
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
  ResearchConsentChanged,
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
  'diary',
  'assistant',
  'realtime',
  'notify',
] as const;

export type ServiceName = (typeof SERVICE_NAMES)[number];

// durable pins the consumer name, as NATS cannot wildcard a name prefix.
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
  auth: {
    ...own('auth'),
    consume: [
      { stream: 'PROFILE', filter: ProfileAdminAction.type, durable: 'auth-profile-admin-action' },
      { stream: 'GROUPS', filter: GroupsAdminAction.type, durable: 'auth-groups-admin-action' },
      { stream: 'NOTIFY', filter: NotifyAdminAction.type, durable: 'auth-notify-admin-action' },
      {
        stream: 'ANALYTICS',
        filter: AnalyticsAdminAction.type,
        durable: 'auth-analytics-admin-action',
      },
      {
        stream: 'ASSISTANT',
        filter: AssistantAdminAction.type,
        durable: 'auth-assistant-admin-action',
      },
    ],
  },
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
      { stream: 'ASSISTANT', filter: RiskFlagged.type, durable: 'groups-companion-risk' },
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
  diary: {
    ...own('diary'),
    consume: [{ stream: 'AUTH', filter: UserDeleted.type, durable: 'diary-user-deleted' }],
  },
  assistant: {
    ...own('assistant'),
    consume: [
      { stream: 'AUTH', filter: UserDeleted.type, durable: 'assistant-user-deleted' },
      { stream: 'GROUPS', filter: SupportClosed.type, durable: 'assistant-support-closed' },
    ],
  },
  // redacted events only: never registered, assessment.completed, risk, support, matcher or notify
  analytics: {
    ...own('analytics'),
    consume: [
      { stream: 'AUTH', filter: UserCreated.type, durable: 'analytics-user-created' },
      { stream: 'AUTH', filter: UserDeleted.type, durable: 'analytics-user-deleted' },
      { stream: 'PROFILE', filter: AssessmentSummary.type, durable: 'analytics-summary' },
      {
        stream: 'PROFILE',
        filter: ResearchConsentChanged.type,
        durable: 'analytics-research-consent',
      },
      { stream: 'GROUPS', filter: GroupChanged.type, durable: 'analytics-group-changed' },
      { stream: 'GROUPS', filter: MembershipJoined.type, durable: 'analytics-member-joined' },
      { stream: 'GROUPS', filter: MembershipLeft.type, durable: 'analytics-member-left' },
      {
        stream: 'GROUPS',
        filter: OccurrenceScheduled.type,
        durable: 'analytics-occurrence-scheduled',
      },
      {
        stream: 'GROUPS',
        filter: OccurrenceRescheduled.type,
        durable: 'analytics-occurrence-rescheduled',
      },
      {
        stream: 'GROUPS',
        filter: OccurrenceCancelled.type,
        durable: 'analytics-occurrence-cancelled',
      },
      { stream: 'GROUPS', filter: RematchResolved.type, durable: 'analytics-rematch-resolved' },
      { stream: 'MEET', filter: MeetingStarted.type, durable: 'analytics-meeting-started' },
      { stream: 'MEET', filter: MeetingEnded.type, durable: 'analytics-meeting-ended' },
      { stream: 'MEET', filter: AttendanceRecorded.type, durable: 'analytics-attendance' },
      { stream: 'DIARY', filter: DiaryEntrySaved.type, durable: 'analytics-diary-saved' },
      { stream: 'ASSISTANT', filter: RiskFlagged.type, durable: 'analytics-companion-risk' },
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
      { stream: 'AUTH', filter: UserSuspended.type, durable: 'notify-user-suspended' },
      { stream: 'AUTH', filter: UserRestored.type, durable: 'notify-user-restored' },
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

// Retry grant: never identity, role, email, risk, support or reminder subjects, so a compromised
// analytics cannot forge them. Those are replayed by hand (deploy.md).
const NOT_RETRYABLE = /^auth\.|\.risk\.|\.support\.|\.reminder\./;
export const RETRYABLE_SUBJECTS: ReadonlySet<string> = new Set(
  Object.values(SERVICE_POLICY)
    .flatMap((p) => p.consume.map((c) => c.filter))
    .filter((s) => !NOT_RETRYABLE.test(s)),
);

SERVICE_POLICY.analytics.publish.push(
  '$JS.API.STREAM.INFO.DLQ',
  '$JS.API.STREAM.MSG.GET.DLQ',
  '$JS.API.STREAM.MSG.DELETE.DLQ',
  ...[...RETRYABLE_SUBJECTS].filter((s) => !s.startsWith('analytics.')),
);

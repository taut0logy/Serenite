import { EmailRequested, SessionRevoked, UserDeleted } from './auth-events.js';
import {
  AssessmentCompleted,
  AssessmentSummary,
  ConsentChanged,
  RiskEscalated,
} from './profile-events.js';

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
  consume: Array<{ stream: string; filter: string; durable: string }>;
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
      { stream: 'PROFILE', filter: AssessmentCompleted.type, durable: 'groups-assessments' },
      { stream: 'PROFILE', filter: RiskEscalated.type, durable: 'groups-risk' },
    ],
  },
  matcher: {
    ...own('matcher'),
    consume: [
      {
        stream: 'PROFILE',
        filter: AssessmentCompleted.type,
        durable: 'matcher-assessments',
      },
    ],
  },
  meet: own('meet'),
  scheduler: {
    ...own('scheduler'),
    consume: [{ stream: 'PROFILE', filter: AssessmentSummary.type, durable: 'scheduler-summary' }],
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
  realtime: own('realtime'),
  notify: {
    ...own('notify'),
    consume: [
      { stream: 'AUTH_EMAIL', filter: EmailRequested.type, durable: 'notify-auth-email' },
      { stream: 'PROFILE', filter: RiskEscalated.type, durable: 'notify-risk' },
    ],
  },
};

import { EmailRequested, SessionRevoked } from './auth-events.js';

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
  profile: own('profile'),
  groups: own('groups'),
  matcher: {
    ...own('matcher'),
    consume: [
      {
        stream: 'PROFILE',
        filter: 'profile.assessment.completed.v1',
        durable: 'matcher-assessments',
      },
    ],
  },
  meet: own('meet'),
  scheduler: own('scheduler'),
  social: own('social'),
  // summary only: full assessments stay with profile and matcher
  analytics: {
    ...own('analytics'),
    consume: [
      { stream: 'PROFILE', filter: 'profile.assessment.summary.v1', durable: 'analytics-summary' },
    ],
  },
  realtime: own('realtime'),
  notify: {
    ...own('notify'),
    consume: [{ stream: 'AUTH_EMAIL', filter: EmailRequested.type, durable: 'notify-auth-email' }],
  },
};

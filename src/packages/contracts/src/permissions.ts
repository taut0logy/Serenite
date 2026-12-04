export type ServiceName =
  | 'auth'
  | 'profile'
  | 'groups'
  | 'matcher'
  | 'meet'
  | 'scheduler'
  | 'social'
  | 'analytics'
  | 'realtime';

// durable pins the consumer name: NATS cannot wildcard a name prefix, so
// without it any reader of a stream could pull from another service's consumer.
export interface ServicePolicy {
  publish: string[];
  consume: Array<{ stream: string; filter: string; durable: string }>;
}

const own = (service: ServiceName): ServicePolicy => ({ publish: [`${service}.>`], consume: [] });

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
};

import createClient, { type Client } from 'openapi-fetch';
import type { paths as AuthPaths } from './generated/auth.js';
import type { paths as ProfilePaths } from './generated/profile.js';
import type { paths as GroupsPaths } from './generated/groups.js';
import type { paths as MatcherPaths } from './generated/matcher.js';
import type { paths as NotifyPaths } from './generated/notify.js';
import type { paths as DiaryPaths } from './generated/diary.js';
import type { paths as AssistantPaths } from './generated/assistant.js';
import type { paths as AnalyticsPaths } from './generated/analytics.js';

export type {
  AuthPaths,
  ProfilePaths,
  GroupsPaths,
  MatcherPaths,
  NotifyPaths,
  DiaryPaths,
  AssistantPaths,
  AnalyticsPaths,
  AuthPaths as paths,
};

export interface ApiClientOptions {
  baseUrl: string;
  token?: () => Promise<string | undefined>;
  fetch?: typeof fetch;
}

export function createApiClient(opts: ApiClientOptions): {
  auth: Client<AuthPaths>;
  profile: Client<ProfilePaths>;
  groups: Client<GroupsPaths>;
  matcher: Client<MatcherPaths>;
  notify: Client<NotifyPaths>;
  diary: Client<DiaryPaths>;
  assistant: Client<AssistantPaths>;
  analytics: Client<AnalyticsPaths>;
} {
  const { token } = opts;
  const make = <P extends object>(): Client<P> => {
    const client = createClient<P>({
      baseUrl: opts.baseUrl,
      ...(opts.fetch && { fetch: opts.fetch }),
    });
    if (token) {
      client.use({
        onRequest: async ({ request }) => {
          const value = await token();
          if (value) request.headers.set('authorization', `Bearer ${value}`);
          return request;
        },
      });
    }
    return client;
  };
  return {
    auth: make<AuthPaths>(),
    profile: make<ProfilePaths>(),
    groups: make<GroupsPaths>(),
    matcher: make<MatcherPaths>(),
    notify: make<NotifyPaths>(),
    diary: make<DiaryPaths>(),
    assistant: make<AssistantPaths>(),
    analytics: make<AnalyticsPaths>(),
  };
}

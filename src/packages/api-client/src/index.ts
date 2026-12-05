import createClient, { type Client } from 'openapi-fetch';
import type { paths as AuthPaths } from './generated/auth.js';
import type { paths as ProfilePaths } from './generated/profile.js';

export type { AuthPaths, ProfilePaths, AuthPaths as paths };

export interface ApiClientOptions {
  baseUrl: string;
  token?: () => Promise<string | undefined>;
  fetch?: typeof fetch;
}

export function createApiClient(opts: ApiClientOptions): {
  auth: Client<AuthPaths>;
  profile: Client<ProfilePaths>;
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
  return { auth: make<AuthPaths>(), profile: make<ProfilePaths>() };
}

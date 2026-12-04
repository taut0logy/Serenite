import createClient, { type Client } from 'openapi-fetch';
import type { paths as AuthPaths } from './generated/auth.js';

export type { AuthPaths, AuthPaths as paths };

export interface ApiClientOptions {
  baseUrl: string;
  token?: () => Promise<string | undefined>;
  fetch?: typeof fetch;
}

export function createApiClient(opts: ApiClientOptions): { auth: Client<AuthPaths> } {
  const auth = createClient<AuthPaths>({
    baseUrl: opts.baseUrl,
    ...(opts.fetch && { fetch: opts.fetch }),
  });
  const { token } = opts;
  if (token) {
    auth.use({
      onRequest: async ({ request }) => {
        const value = await token();
        if (value) request.headers.set('authorization', `Bearer ${value}`);
        return request;
      },
    });
  }
  return { auth };
}

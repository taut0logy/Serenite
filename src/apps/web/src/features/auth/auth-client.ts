import { adminClient, twoFactorClient } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';
import { tokenCache } from './token-cache';

export const authClient = createAuthClient({
  basePath: '/v1/auth',
  plugins: [twoFactorClient(), adminClient()],
  // Any auth mutation can change who is signed in, so a cached token may belong to someone else.
  fetchOptions: {
    onRequest: (ctx) => {
      if (ctx.method !== 'GET') tokenCache.clear();
    },
  },
});

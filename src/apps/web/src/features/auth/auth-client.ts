import { adminClient, twoFactorClient } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';

export const authClient = createAuthClient({
  basePath: '/v1/auth',
  plugins: [twoFactorClient(), adminClient()],
});

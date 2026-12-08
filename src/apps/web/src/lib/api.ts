import { createApiClient } from '@serenite/api-client';
import { authClient } from '@/features/auth/auth-client';
import { bearerToken } from '@/features/vault/bearer-token';

export const api = createApiClient({ baseUrl: '' });

let minting: Promise<string> | null = null;

// Calls made together share one token request; nothing is reused once it settles.
export const accessToken = () =>
  (minting ??= bearerToken(() => authClient.$fetch<{ token: string }>('/token')).finally(() => {
    minting = null;
  }));

export const authedApi = createApiClient({ baseUrl: '', token: accessToken });

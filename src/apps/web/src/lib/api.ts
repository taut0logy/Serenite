import { createApiClient } from '@serenite/api-client';
import { authClient } from '@/features/auth/auth-client';
import { tokenCache } from '@/features/auth/token-cache';
import { bearerToken } from '@/features/vault/bearer-token';

export const api = createApiClient({ baseUrl: '' });

export const accessToken = () =>
  tokenCache.get(() => bearerToken(() => authClient.$fetch<{ token: string }>('/token')));

export const authedApi = createApiClient({ baseUrl: '', token: accessToken });

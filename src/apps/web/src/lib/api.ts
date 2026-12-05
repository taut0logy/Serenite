import { createApiClient } from '@serenite/api-client';
import { authClient } from '@/features/auth/auth-client';
import { bearerToken } from '@/features/vault/bearer-token';

export const api = createApiClient({ baseUrl: '' });

export const authedApi = createApiClient({
  baseUrl: '',
  token: () => bearerToken(() => authClient.$fetch<{ token: string }>('/token')),
});

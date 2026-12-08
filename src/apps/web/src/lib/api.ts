import { createApiClient } from '@serenite/api-client';
import { authClient } from '@/features/auth/auth-client';
import { bearerToken } from '@/features/vault/bearer-token';

export const api = createApiClient({ baseUrl: '' });

export const accessToken = () => bearerToken(() => authClient.$fetch<{ token: string }>('/token'));

export const authedApi = createApiClient({ baseUrl: '', token: accessToken });

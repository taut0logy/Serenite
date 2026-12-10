import { redirectIfUnauthorized } from '@/features/auth/unauthorized';
import { apiProblem } from '@/features/vault/api-problem';
import { withStepUp } from './step-up';

export const adminCall = <T>(
  call: () => Promise<{ data?: T | undefined; error?: unknown; response: Response }>,
) =>
  withStepUp(async () => {
    try {
      const { data, error, response } = await call();
      if (response.ok) return data as T;
      throw apiProblem(error, response);
    } catch (error) {
      redirectIfUnauthorized(error);
      throw error;
    }
  });

export const keyed = (key: string) => ({ 'Idempotency-Key': key });

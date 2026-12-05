'use client';

import { toast } from 'sonner';
import { problemKey } from '@/features/auth/problem';
import { redirectIfUnauthorized } from '@/features/auth/unauthorized';
import { useProblemMessage } from '@/features/auth/use-problem-message';

export type VaultFailure = { reauth: true } | { message: string } | null;

export function useVaultFailure(onStale: () => void) {
  const problem = useProblemMessage();
  return (error: unknown): VaultFailure => {
    redirectIfUnauthorized(error);
    const key = problemKey(error);
    if (key === 'reauthentication_required') return { reauth: true };
    if (key === 'key_vault_version_conflict') {
      toast.error(problem(error));
      onStale();
      return null;
    }
    return { message: problem(error) };
  };
}

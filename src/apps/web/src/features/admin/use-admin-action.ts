'use client';

import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { StepUpRequired } from './step-up';
import { useAdminProblem } from './use-admin-problem';
import { useIdempotencyKey } from './use-idempotency-key';

export function useAdminAction() {
  const t = useTranslations('admin');
  const problem = useAdminProblem();
  const withKey = useIdempotencyKey();
  return async (kind: string, run: (key: string) => Promise<unknown>, onDone: () => void) => {
    try {
      await withKey(kind, run);
      toast.success(t('done'));
      onDone();
      return null;
    } catch (error) {
      return error instanceof StepUpRequired ? null : problem(error);
    }
  };
}

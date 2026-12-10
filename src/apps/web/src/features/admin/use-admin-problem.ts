import { useTranslations } from 'next-intl';
import { useProblemMessage } from '@/features/auth/use-problem-message';
import { KNOWN_PROBLEMS } from './problem-codes';
import { StepUpRequired } from './step-up';
import type en from '../../i18n/messages/en.json';

type Key = keyof (typeof en)['admin']['problems'];
export function useAdminProblem() {
  const t = useTranslations('admin.problems');
  const fallback = useProblemMessage();
  return (error: unknown) => {
    if (error instanceof StepUpRequired) return t('stepUp');
    const code = (error as { code?: unknown } | null)?.code;
    const known = (KNOWN_PROBLEMS as readonly unknown[]).includes(code);
    return known ? t((code as string).replace(/\./g, '_') as Key) : fallback(error);
  };
}

import { useTranslations } from 'next-intl';
import { problemKey } from './problem';

export function useProblemMessage() {
  const t = useTranslations('auth.problems');
  return (error: unknown) => t(problemKey(error));
}

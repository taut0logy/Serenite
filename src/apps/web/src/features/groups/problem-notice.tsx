'use client';

import { useTranslations } from 'next-intl';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { AssessmentNeeded } from './assessment-needed';
import { PausedNotice } from './paused-notice';
import { groupProblemKey, groupProblemNext, problemCode } from './problem-message';

export function ProblemNotice({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const t = useTranslations('groups');
  const code = problemCode(error);
  const next = groupProblemNext(code);
  if (next === 'paused') return <PausedNotice />;
  if (next === 'checkin') return <AssessmentNeeded />;
  const link =
    next === 'browse' || next === 'recommendations'
      ? { href: '/groups', label: t(`actions.${next}`) }
      : next === 'mine'
        ? { href: '/groups/mine', label: t('actions.mine') }
        : null;
  return (
    <Alert variant="destructive" className="min-w-0">
      <AlertDescription className="grid gap-3">
        <p>{t(groupProblemKey(code))}</p>
        {link && (
          <Button asChild variant="outline" className="justify-self-start">
            <Link href={link.href}>{link.label}</Link>
          </Button>
        )}
        {next === 'retry' && onRetry && (
          <Button variant="outline" className="justify-self-start" onClick={onRetry}>
            {t('actions.retry')}
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}

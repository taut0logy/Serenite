'use client';

import { useTranslations } from 'next-intl';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { useProblemMessage } from '@/features/auth/use-problem-message';
import { CrisisResources } from './crisis-resources';
import { STEP_PANEL } from './step-panel';

export function FinishScreen({
  submitting,
  failure,
  canStartOver,
  escalated,
  done,
  canUndo,
  storedStands,
  onSubmit,
  onUndo,
  onStartOver,
}: {
  submitting: boolean;
  failure: { error: unknown } | null;
  canStartOver: boolean;
  escalated: boolean;
  done: boolean;
  canUndo: boolean;
  storedStands: boolean;
  onSubmit: () => void;
  onUndo: () => void;
  onStartOver: () => void;
}) {
  const t = useTranslations('assessment.finish');
  const problem = useProblemMessage();
  if (done)
    return (
      <section className={STEP_PANEL} aria-labelledby="done-title">
        <h2 id="done-title" className="section-title">
          {t('doneTitle')}
        </h2>
        <p>{t('doneBody')}</p>
        {storedStands && <p>{t('storedStands')}</p>}
        {escalated && (
          <>
            <p>{t('escalated')}</p>
            <CrisisResources />
          </>
        )}
        <Button asChild size="lg" className="justify-self-start">
          <Link href="/assessment/results">{t('results')}</Link>
        </Button>
      </section>
    );
  return (
    <section className={STEP_PANEL} aria-labelledby="finish-title">
      <h2 id="finish-title" className="section-title">
        {t('title')}
      </h2>
      <p>{t('body')}</p>
      <div role="alert">
        {failure && (
          <Alert variant="destructive">
            <AlertDescription>
              {t('failed')} {problem(failure.error)}
            </AlertDescription>
          </Alert>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="lg" disabled={submitting} aria-busy={submitting} onClick={onSubmit}>
          {submitting ? t('submitting') : failure ? t('retry') : t('submit')}
        </Button>
        {canUndo && (
          <Button variant="ghost" disabled={submitting} onClick={onUndo}>
            {t('undo')}
          </Button>
        )}
        {failure && canStartOver && (
          <Button variant="outline" disabled={submitting} onClick={onStartOver}>
            {t('startOver')}
          </Button>
        )}
      </div>
    </section>
  );
}

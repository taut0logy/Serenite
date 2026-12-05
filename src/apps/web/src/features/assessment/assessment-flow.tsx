'use client';

import { nextStep } from '@serenite/assessment-banks';
import type { Bytes } from '@serenite/crypto';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { useProblemMessage } from '@/features/auth/use-problem-message';
import { ConflictDialog } from './conflict-dialog';
import { CrisisPanel } from './crisis-panel';
import { FinishScreen } from './finish-screen';
import { ItemScreen } from './item-screen';
import { canStartOver } from './problem-message';
import { PrioritiesRanking } from './priorities-ranking';
import { ResumeCard } from './resume-card';
import { SaveStatus } from './save-status';
import { StartCard } from './start-card';
import { TraumaGate } from './trauma-gate';
import { useAssessment } from './use-assessment';

export function AssessmentFlow({ userId, vaultKey }: { userId: string; vaultKey: Bytes }) {
  const problem = useProblemMessage();
  const a = useAssessment(userId, vaultKey);
  const { state, dispatch } = a;
  const session = state.session;
  const step = session ? nextStep(session) : null;
  const canUndo = (session?.history.length ?? 0) > 0;
  const undo = () => dispatch({ type: 'undo' });
  const sitting = state.phase !== 'loading' && state.phase !== 'entry' && state.phase !== 'resume';

  if (state.phase === 'loading')
    return a.error ? (
      <LoadFailed message={problem(a.error)} onRetry={() => void a.load()} />
    ) : (
      <LoadingStatus />
    );

  return (
    <div className="grid gap-4">
      {a.error !== null && state.phase !== 'finishing' && (
        <div role="alert" className="text-sm text-destructive">
          {problem(a.error)}
        </div>
      )}
      {state.phase === 'entry' && (
        <StartCard
          completedAt={a.completedAt}
          discarded={a.discarded}
          busy={false}
          onStart={() => void a.begin()}
        />
      )}
      {state.phase === 'resume' && (
        <ResumeCard busy={false} onContinue={a.resume} onStartOver={() => void a.begin()} />
      )}
      {sitting && state.phase !== 'done' && <SaveStatus state={state.saveState} />}
      {state.phase === 'running' && step?.type === 'item' && (
        <ItemScreen
          key={step.item.id}
          item={step.item}
          number={(session?.history.filter((h) => h.kind === 'item').length ?? 0) + 1}
          unclear={state.unclear}
          canUndo={canUndo}
          onAnswer={(value, ms) => dispatch({ type: 'answer', value, ms })}
          onFreeText={(text, ms) => a.answerFreeText(step.item.id, text, ms)}
          onUndo={undo}
        />
      )}
      {state.phase === 'running' && step?.type === 'traumaGate' && (
        <TraumaGate
          canUndo={canUndo}
          onAnswer={(exposed) => dispatch({ type: 'gate', exposed })}
          onUndo={undo}
        />
      )}
      {state.phase === 'running' && step?.type === 'priorities' && (
        <PrioritiesRanking
          canUndo={canUndo}
          onSubmit={(ranking) => dispatch({ type: 'rank', ranking })}
          onUndo={undo}
        />
      )}
      {(state.phase === 'finishing' || state.phase === 'submitting' || state.phase === 'done') && (
        <FinishScreen
          submitting={state.phase === 'submitting'}
          failure={state.submitFailed ? { error: a.error } : null}
          canStartOver={canStartOver(a.error, !!session?.riskDetected)}
          escalated={state.riskEscalated}
          done={state.phase === 'done'}
          canUndo={canUndo}
          storedStands={a.storedStands}
          onSubmit={() => void a.submit()}
          onUndo={undo}
          onStartOver={() => void a.begin()}
        />
      )}
      <CrisisPanel
        open={state.crisisOpen}
        onAcknowledge={() => dispatch({ type: 'acknowledgeCrisis' })}
      />
      <ConflictDialog open={state.conflict} onReload={() => void a.reload()} />
    </div>
  );
}

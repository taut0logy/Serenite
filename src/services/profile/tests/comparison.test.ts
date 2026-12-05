import { AssessmentSummary } from '@serenite/contracts';
import { expect, test } from 'vitest';
import { pending } from '../src/application/ports.js';
import { compareThetas } from '../src/domain/comparison.js';

const at = (theta: number) => ({ theta });

test('comparison: improved, worsened, stable at the 0.3 edge; fewer than two gives null', () => {
  const out = compareThetas(
    { a: at(0.5), b: at(0), c: at(0), d: at(0.5) },
    { a: at(0.1), b: at(0.3), c: at(0.29), d: at(0.5), e: at(1) },
  );
  expect(out).toEqual([
    { domain: 'a', verdict: 'improved' },
    { domain: 'b', verdict: 'worsened' },
    { domain: 'c', verdict: 'stable' },
    { domain: 'd', verdict: 'stable' },
    { domain: 'e', verdict: 'stable' },
  ]);
});

test('a payload carrying thetas is rejected for the summary event at the source', () => {
  const summary = {
    userId: 'u',
    assessmentId: 'a',
    completedAt: new Date().toISOString(),
    overallSeverity: 'MILD' as const,
    riskFlag: false,
    riskEscalated: false,
    reassessDueAt: new Date().toISOString(),
  };
  expect(() => pending(AssessmentSummary, summary)).not.toThrow();
  expect(() =>
    pending(AssessmentSummary, { ...summary, thetas: { depression: 1 } } as typeof summary),
  ).toThrow();
});

import { expect, test } from 'vitest';
import {
  AssessmentCompleted,
  AssessmentSummary,
  EligibilitySnapshot,
  ResearchConsentChanged,
  RiskEscalated,
  SERVICE_POLICY,
} from '../src/index.js';

const at = '2026-12-05T10:00:00.000Z';
const summary = {
  userId: 'u1',
  assessmentId: 'a1',
  completedAt: at,
  overallSeverity: 'MILD',
  riskFlag: false,
  riskEscalated: false,
  reassessDueAt: at,
};
const risk = { userId: 'u1', assessmentId: 'a1', reason: 'direct', escalatedAt: at };

test('summary and risk.escalated schemas reject thetas, se, raws and priorities', () => {
  expect(AssessmentSummary.data.safeParse(summary).success).toBe(true);
  expect(RiskEscalated.data.safeParse(risk).success).toBe(true);
  for (const extra of [{ thetas: {} }, { se: 0.4 }, { phq9Raw: 12 }, { priorities: ['mood'] }]) {
    expect(AssessmentSummary.data.safeParse({ ...summary, ...extra }).success).toBe(false);
    expect(RiskEscalated.data.safeParse({ ...risk, ...extra }).success).toBe(false);
  }
});

test('completed carries thetas; eligibility snapshot has no clinical detail beyond band and risk', () => {
  const completed = {
    userId: 'u1',
    assessmentId: 'a1',
    completedAt: at,
    overallSeverity: 'MILD',
    riskFlag: false,
    riskEscalated: false,
    parameterSetId: 'p',
    thetas: { depression: { theta: 0.2, se: 0.4 } },
    traumaExposed: false,
    priorities: ['mood'],
    qualityFlagged: false,
  };
  expect(AssessmentCompleted.data.safeParse(completed).success).toBe(true);
  expect(
    EligibilitySnapshot.safeParse({
      userId: 'u1',
      assessmentId: 'a1',
      overallSeverity: 'MILD',
      riskEscalated: true,
      completedAt: at,
    }).success,
  ).toBe(true);
});

test('only the intended services read profile events', () => {
  const readers = (type: string) =>
    Object.entries(SERVICE_POLICY)
      .filter(([, p]) => p.consume.some((c) => c.filter === type))
      .map(([name]) => name)
      .sort();
  expect(readers(AssessmentCompleted.type)).toEqual(['matcher']);
  expect(readers(AssessmentSummary.type)).toEqual(['analytics', 'scheduler']);
  expect(readers(ResearchConsentChanged.type)).toEqual(['analytics']);
  expect(readers(RiskEscalated.type)).toEqual(['groups']);
});

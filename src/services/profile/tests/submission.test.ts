import { PARAMETER_SET_ID, PRIORITIES } from '@serenite/assessment-banks';
import { expect, test } from 'vitest';
import { reassessDueAt } from '../src/domain/cadence.js';
import { eligibility } from '../src/domain/eligibility.js';
import {
  SubmissionRejected,
  verifySubmission,
  type SubmissionInput,
} from '../src/domain/submission.js';

const est = { theta: 0.1, se: 0.4 };
const base = (over: Partial<SubmissionInput> = {}): SubmissionInput => ({
  parameterSetId: PARAMETER_SET_ID,
  thetas: {
    depression: est,
    anxiety: est,
    sleep: est,
    social: est,
    selfWorth: est,
  },
  anchors: { phq9Raw: 12, gad7Raw: 4, pcptsd5Raw: null, phq9Item9: 0 },
  traumaExposed: false,
  priorities: [...PRIORITIES],
  freeTextRiskDetected: false,
  claimedBand: 'MODERATE',
  ...over,
});
const rejects = (input: SubmissionInput, code: string) => {
  try {
    verifySubmission(input);
  } catch (err) {
    expect(err).toBeInstanceOf(SubmissionRejected);
    expect((err as SubmissionRejected).code).toBe(code);
    return;
  }
  throw new Error('expected a rejection');
};

test('band derived from raws; a forged milder claimed band throws band_mismatch', () => {
  expect(verifySubmission(base()).overallSeverity).toBe('MODERATE');
  rejects(base({ claimedBand: 'MILD' }), 'assessment.band_mismatch');
  rejects(
    base({ anchors: { phq9Raw: 20, gad7Raw: 4, pcptsd5Raw: null, phq9Item9: 0 } }),
    'assessment.band_mismatch',
  );
});

test('item 9 above zero under a benign claimed band: derived band wins, risk escalated', () => {
  const anchors = { phq9Raw: 3, gad7Raw: 0, pcptsd5Raw: null, phq9Item9: 2 };
  const out = verifySubmission(base({ anchors, claimedBand: 'MINIMAL' }));
  expect(out).toMatchObject({
    overallSeverity: 'MINIMAL',
    riskEscalated: true,
    riskReason: 'direct',
  });
  rejects(base({ anchors, claimedBand: 'MODERATE' }), 'assessment.band_mismatch');
});

test('hostile shapes: unknown or missing domain, trauma theta without exposure, pcptsd5Raw without exposure, item 9 above phq9Raw, duplicate priorities, unknown parameter set', () => {
  const invalid = 'assessment.invalid_submission';
  const missing = base().thetas;
  delete missing['depression'];
  rejects(base({ thetas: missing }), invalid);
  rejects(base({ thetas: { ...base().thetas, mood: est } }), invalid);
  rejects(base({ thetas: { ...base().thetas, trauma: est } }), invalid);
  const parsed = JSON.parse('{"__proto__":{"theta":0,"se":1}}') as SubmissionInput['thetas'];
  rejects(base({ thetas: { ...base().thetas, ...parsed } }), invalid);
  rejects(base({ anchors: { phq9Raw: 12, gad7Raw: 4, pcptsd5Raw: 3, phq9Item9: 0 } }), invalid);
  rejects(base({ traumaExposed: true }), invalid);
  rejects(
    base({
      anchors: { phq9Raw: 1, gad7Raw: 4, pcptsd5Raw: null, phq9Item9: 2 },
      claimedBand: 'MILD',
    }),
    invalid,
  );
  rejects(base({ anchors: { phq9Raw: 28, gad7Raw: 4, pcptsd5Raw: null, phq9Item9: 0 } }), invalid);
  rejects(base({ priorities: ['mood', 'mood', 'worry', 'sleep', 'connection'] }), invalid);
  rejects(base({ priorities: ['mood', 'worry', 'sleep', 'connection', 'other'] }), invalid);
  rejects(base({ parameterSetId: 'ps-other' }), 'assessment.unknown_parameter_set');
});

test('trauma exposure needs the trauma theta and a PC-PTSD-5 total; combination escalates', () => {
  const out = verifySubmission(
    base({
      traumaExposed: true,
      thetas: { ...base().thetas, trauma: est },
      anchors: { phq9Raw: 16, gad7Raw: 4, pcptsd5Raw: 4, phq9Item9: 0 },
      claimedBand: 'SEVERE',
    }),
  );
  expect(out).toMatchObject({ riskEscalated: true, riskReason: 'combination' });
});

test('cadence 14 / 7 days; eligibility stays escalated for 7 days after an escalation even when the latest is benign', () => {
  const at = new Date('2026-12-01T00:00:00Z');
  expect(reassessDueAt(at, false).toISOString()).toBe('2026-12-15T00:00:00.000Z');
  expect(reassessDueAt(at, true).toISOString()).toBe('2026-12-08T00:00:00.000Z');

  const latest = {
    id: 'a2',
    userId: 'u',
    overallSeverity: 'MILD' as const,
    riskEscalated: false,
    completedAt: at,
  };
  const day = 24 * 60 * 60 * 1000;
  const escalated = new Date(at.getTime() - 1000);
  expect(eligibility(latest, escalated, new Date(at.getTime() + 6 * day)).riskEscalated).toBe(true);
  expect(eligibility(latest, escalated, new Date(at.getTime() + 7 * day)).riskEscalated).toBe(
    false,
  );
  expect(eligibility(latest, null, at).riskEscalated).toBe(false);
  expect(eligibility({ ...latest, riskEscalated: true }, null, at).riskEscalated).toBe(true);
});

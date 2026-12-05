import { expect, test } from 'vitest';
import { InvalidAnchorsError, deriveOutcome, type AnchorScores } from '../src/index.js';

const s = (o: Partial<AnchorScores> = {}): AnchorScores => ({
  phq9Raw: 0,
  gad7Raw: 0,
  pcptsd5Raw: null,
  phq9Item9: 0,
  ...o,
});
const band = (o: Partial<AnchorScores>) => deriveOutcome(s(o), false).overallSeverity;

test('PHQ-9 and GAD-7 band boundaries', () => {
  expect([4, 5, 9, 10, 14, 15, 19, 20].map((phq9Raw) => band({ phq9Raw }))).toEqual([
    'MINIMAL',
    'MILD',
    'MILD',
    'MODERATE',
    'MODERATE',
    'SEVERE',
    'SEVERE',
    'SEVERE',
  ]);
  expect([4, 5, 9, 10, 14, 15].map((gad7Raw) => band({ gad7Raw }))).toEqual([
    'MINIMAL',
    'MILD',
    'MILD',
    'MODERATE',
    'MODERATE',
    'SEVERE',
  ]);
  expect(band({ phq9Raw: 6, gad7Raw: 12 })).toBe('MODERATE');
});

test('item 9 above zero flags and escalates; combination escalates without a direct signal', () => {
  expect(deriveOutcome(s({ phq9Raw: 3, phq9Item9: 1 }), false)).toMatchObject({
    riskFlag: true,
    riskEscalated: true,
    riskReason: 'direct',
  });
  expect(deriveOutcome(s({ phq9Raw: 15, pcptsd5Raw: 4 }), false)).toMatchObject({
    riskFlag: false,
    riskEscalated: true,
    riskReason: 'combination',
  });
  expect(deriveOutcome(s({ phq9Raw: 14, pcptsd5Raw: 5 }), false).riskEscalated).toBe(false);
});

test('item 9 may equal phq9Raw; PC-PTSD-5 cut and null trauma do not escalate alone', () => {
  expect(deriveOutcome(s({ phq9Raw: 1, phq9Item9: 1 }), false).riskFlag).toBe(true);
  expect(deriveOutcome(s({ phq9Raw: 3, phq9Item9: 3 }), false).riskFlag).toBe(true);
  expect(deriveOutcome(s({ phq9Raw: 15, pcptsd5Raw: 3 }), false).riskEscalated).toBe(false);
  expect(deriveOutcome(s({ phq9Raw: 27, pcptsd5Raw: null }), false).riskEscalated).toBe(false);
});

test('free-text disclosure raises risk and nothing lowers it', () => {
  expect(deriveOutcome(s(), true)).toMatchObject({ riskFlag: true, riskEscalated: true });
  expect(deriveOutcome(s(), false)).toMatchObject({ riskFlag: false, riskReason: null });
});

test('out-of-range, non-integer, or item 9 above phq9Raw throws', () => {
  for (const bad of [
    { phq9Raw: 28 },
    { phq9Raw: -1 },
    { gad7Raw: 22 },
    { gad7Raw: 1.5 },
    { pcptsd5Raw: 6 },
    { phq9Item9: 4, phq9Raw: 10 },
    { phq9Item9: 2, phq9Raw: 1 },
    { pcptsd5Raw: Number.NaN },
    { pcptsd5Raw: -1 },
  ]) {
    expect(() => deriveOutcome(s(bad), false)).toThrow(InvalidAnchorsError);
  }
});

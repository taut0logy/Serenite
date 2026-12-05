import { expect, test } from 'vitest';
import {
  BANKS,
  DOMAINS,
  PRIORITIES,
  createSession,
  deriveOutcome,
  nextStep,
  recordPriorities,
  recordResponse,
  recordRiskDisclosure,
  recordTraumaGate,
  toSubmission,
  undoLast,
  type BankItem,
  type Session,
} from '../src/index.js';

const BANKS_ITEM = (id: string): BankItem =>
  DOMAINS.flatMap((d) => BANKS[d]).find((i) => i.id === id)!;

function run(seed: number, exposed: boolean, pick: (item: BankItem) => number): Session {
  let s = createSession(seed);
  for (let guard = 0; guard < 200; guard++) {
    const step = nextStep(s);
    if (step.type === 'done') return s;
    if (step.type === 'traumaGate') s = recordTraumaGate(s, exposed);
    else if (step.type === 'priorities') s = recordPriorities(s, PRIORITIES);
    else s = recordResponse(s, step.domain, step.item.id, pick(step.item), 2000);
  }
  throw new Error('sitting did not finish');
}

test('nextStep is pure: same session, same item; undo restores the same item', () => {
  let s = recordResponse(createSession(7), 'depression', 'phq1', 1);
  expect(nextStep(s)).toEqual(nextStep(s));
  const before = nextStep(s);
  s = recordResponse(s, 'depression', 'phq2', 2);
  expect(nextStep(undoLast(s))).toEqual(before);
});

test('resume: a JSON round trip past the anchors gives the same item; undo restores an adaptive item', () => {
  let s = createSession(11);
  const adaptive = (): boolean => {
    const step = nextStep(s);
    return step.type === 'item' && !step.item.forced;
  };
  while (!adaptive()) {
    const step = nextStep(s);
    if (step.type !== 'item') throw new Error('unexpected step');
    s = recordResponse(s, step.domain, step.item.id, 1);
  }
  for (let n = 0; n < 2; n++) {
    const step = nextStep(s);
    if (step.type !== 'item') throw new Error('unexpected step');
    s = recordResponse(s, step.domain, step.item.id, n + 1);
  }
  const resumed = JSON.parse(JSON.stringify(s)) as Session;
  expect(nextStep(resumed)).toEqual(nextStep(s));
  const step = nextStep(s);
  if (step.type !== 'item') throw new Error('unexpected step');
  const next = recordResponse(s, step.domain, step.item.id, 0);
  expect(nextStep(undoLast(next))).toEqual(step);
});

test('a scripted all-zero sitting reaches done; trauma is skipped when not exposed', () => {
  const s = run(1, false, () => 0);
  expect(s.responses.trauma).toBeUndefined();
  expect(toSubmission(s)).toMatchObject({ claimedBand: 'MINIMAL', traumaExposed: false });
});

test('all-maximum sitting gives finite thetas and escalated risk', () => {
  const sub = toSubmission(run(2, true, (i) => i.b.length));
  for (const e of Object.values(sub.thetas))
    expect(Number.isFinite(e.theta) && Number.isFinite(e.se)).toBe(true);
  expect(sub.thetas.trauma).toBeDefined();
  expect(deriveOutcome(sub.anchors, false)).toMatchObject({
    riskEscalated: true,
    overallSeverity: 'SEVERE',
  });
});

test('risk latch survives undoLast; recordResponse rejects bad item, duplicate, bad value', () => {
  let s = recordRiskDisclosure(recordResponse(createSession(3), 'depression', 'phq1', 1));
  expect(undoLast(s).riskDetected).toBe(true);
  expect(() => recordResponse(s, 'depression', 'gad1', 0)).toThrow(RangeError);
  expect(() => recordResponse(s, 'depression', 'phq1', 0)).toThrow(RangeError);
  expect(() => recordResponse(s, 'depression', 'phq2', 4)).toThrow(RangeError);
  expect(() => recordPriorities(s, ['mood'])).toThrow(RangeError);
  s = undoLast(s);
  expect(s.responses.depression).toEqual([]);
});

test('toSubmission throws before done and carries no responses', () => {
  expect(() => toSubmission(createSession(1))).toThrow();
  expect(toSubmission(run(6, false, () => 1))).not.toHaveProperty('responses');
});

test('toSubmission anchor scores equal the summed anchor items and item 9, and carry no item-level answers', () => {
  const val = (i: BankItem) => (i.id.charCodeAt(i.id.length - 1) + i.id.length) % (i.b.length + 1);
  const sum = (ids: string[]) => ids.reduce((t, id) => t + val(BANKS_ITEM(id)), 0);
  const ids = (prefix: string, n: number) =>
    Array.from({ length: n }, (_, k) => `${prefix}${k + 1}`);
  const sub = toSubmission(run(4, true, val));
  expect(sub.anchors).toEqual({
    phq9Raw: sum(ids('phq', 9)),
    gad7Raw: sum(ids('gad', 7)),
    pcptsd5Raw: sum(ids('pt_a', 5)),
    phq9Item9: val(BANKS_ITEM('phq9')),
  });
  expect(Object.keys(sub.anchors).sort()).toEqual([
    'gad7Raw',
    'pcptsd5Raw',
    'phq9Item9',
    'phq9Raw',
  ]);
});
